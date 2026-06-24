import { GoogleGenAI } from "@google/genai";
import { VideoJob } from "../types";

// Extend Window interface for AI Studio specific methods
declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

export async function checkApiKey(): Promise<boolean> {
  if (typeof window.aistudio === 'undefined') return true; // Fallback for local dev if needed
  return await window.aistudio.hasSelectedApiKey();
}

export async function openApiKeyDialog(): Promise<void> {
  if (typeof window.aistudio !== 'undefined') {
    await window.aistudio.openSelectKey();
  }
}

export async function generateVideo(job: VideoJob): Promise<string> {
  // Create a new instance right before the call to ensure latest API key
  const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("API key is missing. Please select an API key.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const config: any = {
    numberOfVideos: job.quantity,
    resolution: job.quality === '4K' ? '4k' : job.quality,
    aspectRatio: job.aspectRatio,
  };

  const payload: any = {
    model: job.model,
    prompt: job.prompt,
    config,
  };

  if (job.inputType === 'image' && job.imageData) {
    payload.image = {
      imageBytes: job.imageData.split(',')[1] || job.imageData,
      mimeType: 'image/png', // Assuming PNG for now
    };
  }

  try {
    let operation = await ai.models.generateVideos(payload);

    // Polling for completion
    while (!operation.done) {
      await new Promise(resolve => setTimeout(resolve, 10000));
      operation = await ai.operations.getVideosOperation({ operation });
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!downloadLink) {
      throw new Error("Failed to get video download link.");
    }

    // Fetch the video with the API key header
    const response = await fetch(downloadLink, {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to download video: ${response.statusText}`);
    }

    const blob = await response.blob();
    return URL.createObjectURL(blob);
  } catch (error: any) {
    if (error.message?.includes("Requested entity was not found")) {
      // This might indicate the API key is invalid or expired
      throw new Error("API_KEY_EXPIRED");
    }
    throw error;
  }
}
