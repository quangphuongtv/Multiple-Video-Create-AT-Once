import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Play, 
  Download, 
  RotateCcw, 
  Trash2, 
  Video, 
  Image as ImageIcon, 
  Layout, 
  Settings2, 
  CheckCircle2, 
  XCircle, 
  Loader2,
  AlertCircle,
  ExternalLink,
  Upload,
  ChevronDown,
  ChevronUp,
  ListVideo
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { 
  VideoJob, 
  VideoInputType, 
  VideoModel, 
  VideoAspectRatio, 
  VideoQuality 
} from './types';
import { checkApiKey, openApiKeyDialog, generateVideo } from './lib/gemini';
import { cn } from '@/lib/utils';

export default function App() {
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [hasApiKey, setHasApiKey] = useState<boolean>(false);
  const [isCheckingKey, setIsCheckingKey] = useState(true);
  
  // Form state
  const [singlePrompt, setSinglePrompt] = useState('');
  const [batchPrompts, setBatchPrompts] = useState('');
  const [inputType, setInputType] = useState<VideoInputType>('text');
  const [model, setModel] = useState<VideoModel>('veo-3.1-lite-generate-preview');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [quality, setQuality] = useState<VideoQuality>('1080p');
  const [quantity, setQuantity] = useState(1);
  const [imageData, setImageData] = useState<string | null>(null);

  // Queue control
  const lastStartedTimes = useRef<number[]>([]);
  const processingCount = jobs.filter(j => j.status === 'processing').length;

  useEffect(() => {
    const init = async () => {
      const hasKey = await checkApiKey();
      setHasApiKey(hasKey);
      setIsCheckingKey(false);
    };
    init();
  }, []);

  const handleApiKeySelect = async () => {
    await openApiKeyDialog();
    setHasApiKey(true);
  };

  const addJob = useCallback((prompt: string) => {
    const newJob: VideoJob = {
      id: Math.random().toString(36).substring(7),
      prompt,
      inputType,
      model,
      aspectRatio,
      quantity,
      quality,
      imageData: imageData || undefined,
      status: 'pending',
      createdAt: Date.now(),
      progress: 0
    };
    setJobs(prev => [newJob, ...prev]);
  }, [inputType, model, aspectRatio, quantity, quality, imageData]);

  const handleAddSingle = () => {
    if (!singlePrompt.trim()) return;
    addJob(singlePrompt);
    setSinglePrompt('');
    toast.success('Job added to queue');
  };

  const handleAddBatch = () => {
    const prompts = batchPrompts.split('\n').filter(p => p.trim());
    if (prompts.length === 0) return;
    prompts.forEach(p => addJob(p));
    setBatchPrompts('');
    toast.success(`${prompts.length} jobs added to queue`);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageData(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const retryJob = (id: string) => {
    setJobs(prev => prev.map(j => j.id === id ? { ...j, status: 'pending', error: undefined, progress: 0 } : j));
  };

  const removeJob = (id: string) => {
    setJobs(prev => prev.filter(j => j.id !== id));
  };

  const downloadAll = () => {
    const completedJobs = jobs.filter(j => j.status === 'completed' && j.resultUrl);
    if (completedJobs.length === 0) {
      toast.error('No completed videos to download');
      return;
    }
    completedJobs.forEach(j => {
      const a = document.createElement('a');
      a.href = j.resultUrl!;
      a.download = `video-${j.id}.mp4`;
      a.click();
    });
  };

  // Queue Processor
  useEffect(() => {
    const processQueue = async () => {
      const now = Date.now();
      // Clean up old start times (older than 1 minute)
      lastStartedTimes.current = lastStartedTimes.current.filter(t => now - t < 60000);

      if (processingCount >= 4) return; // Max 4 parallel
      if (lastStartedTimes.current.length >= 4) return; // Max 4 per minute

      const nextJob = jobs.find(j => j.status === 'pending');
      if (!nextJob) return;

      // Start the job
      lastStartedTimes.current.push(now);
      setJobs(prev => prev.map(j => j.id === nextJob.id ? { ...j, status: 'processing', startedAt: now, progress: 10 } : j));

      try {
        const resultUrl = await generateVideo(nextJob);
        setJobs(prev => prev.map(j => j.id === nextJob.id ? { 
          ...j, 
          status: 'completed', 
          resultUrl, 
          completedAt: Date.now(),
          progress: 100 
        } : j));
        toast.success(`Video generated: ${nextJob.prompt.substring(0, 20)}...`);
      } catch (error: any) {
        console.error('Generation failed:', error);
        if (error.message === 'API_KEY_EXPIRED') {
          setHasApiKey(false);
          setJobs(prev => prev.map(j => j.id === nextJob.id ? { ...j, status: 'pending' } : j));
          toast.error('API key expired. Please re-select.');
        } else {
          setJobs(prev => prev.map(j => j.id === nextJob.id ? { 
            ...j, 
            status: 'failed', 
            error: error.message || 'Unknown error' 
          } : j));
          toast.error(`Failed to generate video: ${error.message}`);
        }
      }
    };

    const interval = setInterval(processQueue, 2000);
    return () => clearInterval(interval);
  }, [jobs, processingCount]);

  if (isCheckingKey) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-neutral-50">
        <Loader2 className="w-12 h-12 animate-spin text-neutral-400" />
        <p className="mt-4 text-neutral-500 font-medium">Initializing...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-dark-gray text-white font-sans selection:bg-brand-dark-green selection:text-white">
      <Toaster position="top-right" />
      
      {/* Header */}
      <header className="border-b border-white/10 bg-brand-dark-gray/50 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-orange rounded-xl flex items-center justify-center">
              <Video className="text-black w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">Multiple Video Generation</h1>
              <p className="text-sm text-neutral-400 italic">Create, queue, and manage multiple video generation jobs with ease</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            {!hasApiKey ? (
              <Button onClick={handleApiKeySelect} variant="destructive" className="gap-2 bg-brand-orange hover:bg-brand-orange/90 text-black font-bold border-none">
                <AlertCircle className="w-4 h-4" />
                Select API Key
              </Button>
            ) : (
              <Badge variant="outline" className="bg-brand-dark-green text-white border-brand-dark-green gap-1.5 py-1 px-3">
                <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                API Connected
              </Badge>
            )}
            <Button 
              variant="default" 
              onClick={downloadAll} 
              disabled={jobs.filter(j => j.status === 'completed').length === 0} 
              className="bg-brand-orange hover:bg-brand-orange/90 text-black font-bold border-none"
            >
              <Download className="w-4 h-4 mr-2" />
              Download All
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Input Panel */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="border-white/10 bg-white/5 shadow-xl overflow-hidden text-white">
            <CardHeader className="bg-white/5 border-b border-white/10">
              <CardTitle className="text-lg flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand-orange" />
                New Generation
              </CardTitle>
              <CardDescription className="text-neutral-400">Configure your video generation parameters</CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <Tabs defaultValue="single" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-6 bg-white/5">
                  <TabsTrigger value="single" className="data-[state=active]:bg-brand-orange data-[state=active]:text-black">Single Job</TabsTrigger>
                  <TabsTrigger value="batch" className="data-[state=active]:bg-brand-orange data-[state=active]:text-black">Batch (20-50)</TabsTrigger>
                </TabsList>
                
                <TabsContent value="single" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="prompt">Prompt</Label>
                    <Textarea 
                      id="prompt" 
                      placeholder="Describe the video you want to generate..." 
                      className="min-h-[100px] resize-none"
                      value={singlePrompt}
                      onChange={(e) => setSinglePrompt(e.target.value)}
                    />
                  </div>
                  <Button className="w-full bg-brand-orange hover:bg-brand-orange/90 text-black font-bold border-none" onClick={handleAddSingle} disabled={!hasApiKey}>
                    Add to Queue
                  </Button>
                </TabsContent>
                
                <TabsContent value="batch" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="batch-prompts">Prompts (One per line)</Label>
                    <Textarea 
                      id="batch-prompts" 
                      placeholder="Enter multiple prompts, one per line..." 
                      className="min-h-[200px] resize-none font-mono text-sm"
                      value={batchPrompts}
                      onChange={(e) => setBatchPrompts(e.target.value)}
                    />
                  </div>
                  <Button className="w-full bg-brand-orange hover:bg-brand-orange/90 text-black font-bold border-none" onClick={handleAddBatch} disabled={!hasApiKey}>
                    Add Batch to Queue
                  </Button>
                </TabsContent>
              </Tabs>

              <Separator />

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Input Type</Label>
                  <Select value={inputType} onValueChange={(v) => setInputType(v as VideoInputType)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">Text to Video</SelectItem>
                      <SelectItem value="image">Image to Video</SelectItem>
                      <SelectItem value="frame">Frame to Video</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Model</Label>
                  <Select value={model} onValueChange={(v) => setModel(v as VideoModel)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="veo-2-generate-preview">Veo 2</SelectItem>
                      <SelectItem value="veo-3.1-lite-generate-preview">Veo 3-Fast</SelectItem>
                      <SelectItem value="veo-3.1-generate-preview">Veo 3.1 (High Quality)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {inputType === 'image' && (
                <div className="space-y-2">
                  <Label>Source Image</Label>
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <Input type="file" accept="image/*" onChange={handleImageUpload} className="cursor-pointer" />
                    </div>
                    {imageData && (
                      <div className="w-12 h-12 rounded border overflow-hidden bg-neutral-100">
                        <img src={imageData} alt="Preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Aspect Ratio</Label>
                  <Select value={aspectRatio} onValueChange={(v) => setAspectRatio(v as VideoAspectRatio)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="16:9">16:9 (Landscape)</SelectItem>
                      <SelectItem value="9:16">9:16 (Portrait)</SelectItem>
                      <SelectItem value="1:1">1:1 (Square)</SelectItem>
                      <SelectItem value="4:3">4:3 (Classic)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Quality</Label>
                  <Select value={quality} onValueChange={(v) => setQuality(v as VideoQuality)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="720p">720p</SelectItem>
                      <SelectItem value="1080p">1080p</SelectItem>
                      <SelectItem value="4K" disabled={model === 'veo-3.1-lite-generate-preview'}>4K (High Quality Only)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <Label>Output Quantity</Label>
                  <span className="text-sm font-medium">{quantity}</span>
                </div>
                <Slider 
                  value={[quantity]} 
                  min={1} 
                  max={4} 
                  step={1} 
                  onValueChange={(vals) => setQuantity(vals[0])}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Queue Dashboard */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="border-white/10 bg-white/5 shadow-xl h-full flex flex-col text-white">
            <CardHeader className="bg-white/5 border-b border-white/10 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <ListVideo className="w-5 h-5 text-brand-orange" />
                  Job Queue
                </CardTitle>
                <CardDescription className="text-neutral-400">
                  {jobs.length} total jobs • {processingCount}/4 processing
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="bg-white/10 text-white border-none">
                  {lastStartedTimes.current.length}/4 per min
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0 flex-1">
              <ScrollArea className="h-[calc(100vh-320px)]">
                <div className="p-6 space-y-4">
                  <AnimatePresence initial={false}>
                    {jobs.length === 0 ? (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="flex flex-col items-center justify-center py-20 text-brand-dark-gray/30"
                      >
                        <Video className="w-12 h-12 mb-4 opacity-20" />
                        <p>No jobs in queue. Add one to get started.</p>
                      </motion.div>
                    ) : (
                      jobs.map((job) => (
                        <motion.div
                          key={job.id}
                          layout
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className={cn(
                            "group border rounded-xl p-4 transition-all duration-200",
                            job.status === 'processing' ? "border-brand-orange/50 bg-brand-orange/5 ring-1 ring-brand-orange/20" : 
                            job.status === 'failed' ? "border-red-500/50 bg-red-500/5" : 
                            "border-white/10 bg-white/5 hover:border-white/20"
                          )}
                        >
                          <div className="flex items-start justify-between gap-4 mb-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <Badge variant={
                                  job.status === 'completed' ? 'default' : 
                                  job.status === 'processing' ? 'secondary' : 
                                  job.status === 'failed' ? 'destructive' : 'outline'
                                } className={cn(
                                  "capitalize text-[10px] px-1.5 py-0",
                                  job.status === 'completed' && "bg-brand-dark-green text-white hover:bg-brand-dark-green/90",
                                  job.status === 'processing' && "bg-brand-orange text-black font-bold hover:bg-brand-orange/90"
                                )}>
                                  {job.status}
                                </Badge>
                                <span className="text-[10px] text-neutral-400 font-mono">ID: {job.id}</span>
                              </div>
                              <p className="text-sm font-medium line-clamp-2 text-neutral-800">{job.prompt}</p>
                            </div>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {job.status === 'failed' && (
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-neutral-500" onClick={() => retryJob(job.id)}>
                                  <RotateCcw className="w-4 h-4" />
                                </Button>
                              )}
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-neutral-500 hover:text-red-600" onClick={() => removeJob(job.id)}>
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>

                          {job.status === 'processing' && (
                            <div className="space-y-2 mt-2">
                              <div className="flex justify-between text-[10px] text-brand-dark-green font-bold">
                                <span>Generating video...</span>
                                <span>{job.progress}%</span>
                              </div>
                              <Progress value={job.progress} className="h-1 bg-white/10" />
                            </div>
                          )}

                          {job.status === 'completed' && job.resultUrl && (
                            <div className="mt-4 space-y-3">
                              <div className="relative aspect-video rounded-lg overflow-hidden bg-black group/player">
                                <video 
                                  src={job.resultUrl} 
                                  controls 
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3 text-[10px] text-neutral-500">
                                  <span className="flex items-center gap-1"><Layout className="w-3 h-3" /> {job.aspectRatio}</span>
                                  <span className="flex items-center gap-1"><Settings2 className="w-3 h-3" /> {job.quality}</span>
                                </div>
                                <Button 
                                  size="sm" 
                                  variant="default" 
                                  className="h-7 text-[10px] bg-brand-orange hover:bg-brand-orange/90 text-black font-bold border-none" 
                                  asChild
                                >
                                  <a href={job.resultUrl} download={`video-${job.id}.mp4`} className="flex items-center justify-center w-full">
                                    <Download className="w-3 h-3 mr-1" />
                                    Download
                                  </a>
                                </Button>
                              </div>
                            </div>
                          )}

                          {job.status === 'failed' && (
                            <div className="mt-2 p-2 rounded bg-red-50 border border-red-100 flex items-start gap-2">
                              <AlertCircle className="w-3 h-3 text-red-500 mt-0.5" />
                              <p className="text-[10px] text-red-600 font-medium">{job.error}</p>
                            </div>
                          )}
                        </motion.div>
                      ))
                    )}
                  </AnimatePresence>
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
