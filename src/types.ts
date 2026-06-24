export type VideoInputType = 'text' | 'image' | 'frame';
export type VideoModel = 'veo-3.1-generate-preview' | 'veo-3.1-lite-generate-preview' | 'veo-2-generate-preview';
export type VideoAspectRatio = '1:1' | '4:3' | '16:9' | '9:16';
export type VideoQuality = '720p' | '1080p' | '4K';
export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface VideoJob {
  id: string;
  prompt: string;
  inputType: VideoInputType;
  model: VideoModel;
  aspectRatio: VideoAspectRatio;
  quantity: number;
  quality: VideoQuality;
  imageData?: string; // base64
  status: JobStatus;
  resultUrl?: string;
  error?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  progress?: number;
}

export interface QueueState {
  jobs: VideoJob[];
  concurrency: number;
  rateLimitPerMinute: number;
}
