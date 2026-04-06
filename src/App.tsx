/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { 
  Video, 
  Type as TypeIcon, 
  FileText, 
  Hash, 
  Tag, 
  Mic, 
  Download, 
  Loader2, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle,
  Play,
  Pause,
  Copy,
  Settings,
  Key,
  X,
  Save
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Markdown from 'react-markdown';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface VideoMetadata {
  title: string;
  description: string;
  hashtags: string[];
  tags: string[];
  captions: { time: string; text: string }[];
}

interface GenerationResult {
  metadata: VideoMetadata;
  audioUrl?: string;
  videoUrl?: string;
}

export default function App() {
  const [idea, setIdea] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // API Keys State
  const [geminiApiKey, setGeminiApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [pexelsApiKey, setPexelsApiKey] = useState(() => localStorage.getItem('pexels_api_key') || '');
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    localStorage.setItem('gemini_api_key', geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    localStorage.setItem('pexels_api_key', pexelsApiKey);
  }, [pexelsApiKey]);

  // Check for API key selection for Veo
  const checkApiKey = async () => {
    // @ts-ignore
    if (window.aistudio && !(await window.aistudio.hasSelectedApiKey())) {
      // @ts-ignore
      await window.aistudio.openSelectKey();
    }
  };

  const generateVideoContent = async () => {
    if (!idea.trim()) return;
    
    if (!geminiApiKey) {
      setError('দয়া করে সেটিংস থেকে Gemini API Key যোগ করুন।');
      setShowSettings(true);
      return;
    }

    setIsGenerating(true);
    setProgress(5);
    setError(null);
    setResult(null);
    setStatus('প্রক্রিয়া শুরু হচ্ছে...');

    try {
      console.log("Starting generation with idea:", idea);
      
      // Step 0: Check for API key selection for Veo (Optional, don't block if it fails)
      try {
        setStatus('ভিডিও জেনারেশন পারমিশন চেক করা হচ্ছে...');
        setProgress(10);
        // @ts-ignore
        if (window.aistudio && typeof window.aistudio.hasSelectedApiKey === 'function') {
          // @ts-ignore
          if (!(await window.aistudio.hasSelectedApiKey())) {
            setStatus('দয়া করে ভিডিও জেনারেশনের জন্য API Key সিলেক্ট করুন...');
            // @ts-ignore
            await window.aistudio.openSelectKey();
          }
        }
      } catch (e) {
        console.warn("API Key selection check failed, proceeding anyway...", e);
      }

      const ai = new GoogleGenAI({ apiKey: geminiApiKey });

      // Step 1: Generate Metadata & Script
      setStatus('SEO মেটাডেটা এবং স্ক্রিপ্ট তৈরি হচ্ছে (Gemini 3.1 Pro)...');
      setProgress(20);
      
      const metadataResponse = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: `Create a full YouTube SEO package for this video idea: "${idea}". 
        The language should be Bengali.
        Return the result in JSON format with the following structure:
        {
          "title": "SEO Friendly Title",
          "description": "Full description with timestamps, links, and CTA",
          "hashtags": ["tag1", "tag2", ... (15 total)],
          "tags": ["tag1", "tag2", ... (20 total)],
          "captions": [{"time": "0:00", "text": "Caption line"}, ... (every 2-3 seconds)]
        }`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              captions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING },
                    text: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });

      if (!metadataResponse.text) {
        throw new Error("Gemini থেকে কোনো রেসপন্স পাওয়া যায়নি। আপনার API Key চেক করুন।");
      }

      const metadata: VideoMetadata = JSON.parse(metadataResponse.text);
      setProgress(40);

      // Step 2: Generate Voiceover (TTS)
      setStatus('ভয়েসওভার তৈরি হচ্ছে (Gemini 2.5 Flash TTS)...');
      const scriptText = metadata.captions.map(c => c.text).join(' ');
      
      const ttsResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Say clearly in Bengali: ${scriptText}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const audioBase64 = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      let audioUrl = '';
      if (audioBase64) {
        const binary = atob(audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'audio/wav' });
        audioUrl = URL.createObjectURL(blob);
      }
      setProgress(60);

      // Step 3: Generate Video Preview (Free Stock Video via Pexels)
      setStatus('ফ্রি স্টক ভিডিও খোঁজা হচ্ছে (Pexels API)...');
      let videoUrl = '';
      
      if (pexelsApiKey) {
        try {
          const pexelsResponse = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(idea)}&per_page=1`, {
            headers: {
              Authorization: pexelsApiKey
            }
          });
          if (pexelsResponse.ok) {
            const pexelsData = await pexelsResponse.json();
            if (pexelsData.videos && pexelsData.videos.length > 0) {
              videoUrl = pexelsData.videos[0].video_files.find((f: any) => f.quality === 'hd')?.link || pexelsData.videos[0].video_files[0].link;
            }
          }
        } catch (pErr) {
          console.error("Pexels search failed", pErr);
        }
      }

      // Fallback to Veo if Pexels fails or no key
      if (!videoUrl) {
        setStatus('AI ভিডিও জেনারেট হচ্ছে (Veo)... এটি ১-২ মিনিট সময় নিতে পারে।');
        setProgress(70);
        try {
          let operation = await ai.models.generateVideos({
            model: 'veo-3.1-lite-generate-preview',
            prompt: `A high quality cinematic video for: ${idea}. Realistic style, 4k, professional lighting.`,
            config: {
              numberOfVideos: 1,
              resolution: '720p',
              aspectRatio: '16:9'
            }
          });

          let attempts = 0;
          const maxAttempts = 20; // 200 seconds max
          while (!operation.done && attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 10000));
            operation = await ai.operations.getVideosOperation({ operation: operation });
            attempts++;
            setProgress(70 + (attempts * 1.5)); // Slow progress during video gen
          }

          const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
          if (downloadLink) {
            const videoResponse = await fetch(downloadLink, {
              method: 'GET',
              headers: { 'x-goog-api-key': geminiApiKey },
            });
            const videoBlob = await videoResponse.blob();
            videoUrl = URL.createObjectURL(videoBlob);
          }
        } catch (vErr) {
          console.error("Video generation failed", vErr);
          setStatus('ভিডিও জেনারেশন ব্যর্থ হয়েছে, কিন্তু মেটাডেটা প্রস্তুত।');
        }
      }

      setResult({ metadata, audioUrl, videoUrl });
      setProgress(100);
      setStatus('সম্পন্ন!');
    } catch (err: any) {
      console.error("Generation Error:", err);
      let msg = 'কিছু একটা ভুল হয়েছে। আপনার API Key চেক করুন।';
      if (err.message?.includes('API key not valid')) msg = 'আপনার Gemini API Key সঠিক নয়। দয়া করে সেটিংস চেক করুন।';
      if (err.message?.includes('quota')) msg = 'আপনার API কোটা শেষ হয়ে গেছে।';
      setError(msg + ` (Error: ${err.message})`);
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // Could add a toast here
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 font-sans selection:bg-purple-500/30">
      {/* Header */}
      <header className="border-b border-white/5 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-600 to-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-purple-500/20">
              <Sparkles className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
              AI Video Automator
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-4 text-sm text-gray-400 mr-4">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-green-500" /> SEO Ready</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-green-500" /> Voiceover</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-green-500" /> Free Video</span>
            </div>
            <button 
              onClick={() => setShowSettings(!showSettings)}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors text-gray-400 hover:text-white"
              title="Settings"
            >
              <Settings className={cn("w-6 h-6", showSettings && "text-purple-500")} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12">
        {/* Settings Section */}
        <AnimatePresence>
          {showSettings && (
            <motion.section
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden mb-12"
            >
              <div className="bg-[#121212] border border-purple-500/20 rounded-2xl p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <Key className="w-5 h-5 text-purple-500" /> API Configuration
                  </h3>
                  <button onClick={() => setShowSettings(false)} className="text-gray-500 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-400">Gemini API Key (Required)</label>
                    <div className="relative">
                      <input
                        type="password"
                        value={geminiApiKey}
                        onChange={(e) => setGeminiApiKey(e.target.value)}
                        placeholder="Enter Gemini API Key"
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 focus:border-purple-500 outline-none transition-colors"
                      />
                    </div>
                    <p className="text-[10px] text-gray-500">Get it from <a href="https://aistudio.google.com/app/apikey" target="_blank" className="text-purple-400 underline">Google AI Studio</a></p>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-400">Pexels API Key (Optional for Free Videos)</label>
                    <div className="relative">
                      <input
                        type="password"
                        value={pexelsApiKey}
                        onChange={(e) => setPexelsApiKey(e.target.value)}
                        placeholder="Enter Pexels API Key"
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 focus:border-purple-500 outline-none transition-colors"
                      />
                    </div>
                    <p className="text-[10px] text-gray-500">Get it from <a href="https://www.pexels.com/api/" target="_blank" className="text-purple-400 underline">Pexels API</a></p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button 
                    onClick={() => setShowSettings(false)}
                    className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white px-6 py-2 rounded-xl font-bold transition-colors"
                  >
                    <Save className="w-4 h-4" /> Save Settings
                  </button>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Input Section */}
        <section className="space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              আপনার ভিডিও আইডিয়া লিখুন
            </h2>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">
              একটি মাত্র লাইন থেকে আপনার পুরো ইউটিউব ভিডিওর কন্টেন্ট এবং এসইও জেনারেট করুন।
            </p>
          </div>

          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl blur opacity-25 group-focus-within:opacity-50 transition duration-1000"></div>
            <div className="relative bg-[#121212] border border-white/10 rounded-2xl p-2 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder='যেমন: "কিভাবে মোবাইল দিয়ে ইউটিউব শুরু করবেন"'
                className="flex-1 bg-transparent border-none focus:ring-0 px-4 py-3 text-lg placeholder:text-gray-600"
                onKeyDown={(e) => e.key === 'Enter' && generateVideoContent()}
              />
              <button
                onClick={generateVideoContent}
                disabled={isGenerating || !idea.trim()}
                className={cn(
                  "px-8 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-200",
                  isGenerating 
                    ? "bg-gray-800 text-gray-500 cursor-not-allowed" 
                    : "bg-white text-black hover:bg-gray-200 active:scale-95"
                )}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    তৈরি হচ্ছে...
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" />
                    শুরু করুন
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <AnimatePresence>
            {isGenerating && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                <div className="flex justify-between text-sm font-medium">
                  <span className="text-purple-400">{status}</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                  <motion.div 
                    className="h-full bg-gradient-to-r from-purple-600 to-blue-600"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.5 }}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3 text-red-400">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}
        </section>

        {/* Results Section */}
        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-16 space-y-12"
            >
              {/* Video & Audio Preview */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <Video className="w-5 h-5 text-purple-500" /> ভিডিও প্রিভিউ
                  </h3>
                  <div className="aspect-video bg-black rounded-2xl border border-white/5 overflow-hidden relative group">
                    {result.videoUrl ? (
                      <video src={result.videoUrl} controls className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-gray-600 space-y-2">
                        <Video className="w-12 h-12 opacity-20" />
                        <p className="text-sm">ভিডিও জেনারেশন স্কিপ করা হয়েছে</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <Mic className="w-5 h-5 text-blue-500" /> ভয়েসওভার
                  </h3>
                  <div className="bg-[#121212] border border-white/5 rounded-2xl p-6 flex flex-col justify-center items-center gap-6 h-[calc(100%-2.5rem)]">
                    {result.audioUrl ? (
                      <>
                        <button 
                          onClick={() => {
                            if (isPlaying) audioRef.current?.pause();
                            else audioRef.current?.play();
                            setIsPlaying(!isPlaying);
                          }}
                          className="w-20 h-20 bg-white text-black rounded-full flex items-center justify-center hover:scale-105 transition-transform"
                        >
                          {isPlaying ? <Pause className="w-8 h-8 fill-current" /> : <Play className="w-8 h-8 fill-current ml-1" />}
                        </button>
                        <audio 
                          ref={audioRef} 
                          src={result.audioUrl} 
                          onEnded={() => setIsPlaying(false)}
                          className="hidden" 
                        />
                        <div className="text-center">
                          <p className="font-medium">AI ভয়েসওভার রেডি</p>
                          <p className="text-sm text-gray-500">বাংলা ভাষায় জেনারেট করা হয়েছে</p>
                        </div>
                        <a 
                          href={result.audioUrl} 
                          download="voiceover.wav"
                          className="flex items-center gap-2 text-sm text-purple-400 hover:text-purple-300 transition-colors"
                        >
                          <Download className="w-4 h-4" /> ডাউনলোড করুন
                        </a>
                      </>
                    ) : (
                      <p className="text-gray-600">ভয়েসওভার পাওয়া যায়নি</p>
                    )}
                  </div>
                </div>
              </div>

              {/* SEO Metadata */}
              <div className="space-y-8">
                {/* Title */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <TypeIcon className="w-5 h-5 text-green-500" /> ভিডিও টাইটেল
                    </h3>
                    <button onClick={() => copyToClipboard(result.metadata.title)} className="text-gray-500 hover:text-white transition-colors">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="bg-[#121212] border border-white/5 rounded-xl p-4 text-xl font-bold">
                    {result.metadata.title}
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <FileText className="w-5 h-5 text-yellow-500" /> ডেসক্রিপশন
                    </h3>
                    <button onClick={() => copyToClipboard(result.metadata.description)} className="text-gray-500 hover:text-white transition-colors">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="bg-[#121212] border border-white/5 rounded-xl p-6 prose prose-invert max-w-none">
                    <Markdown>{result.metadata.description}</Markdown>
                  </div>
                </div>

                {/* Tags & Hashtags */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold flex items-center gap-2">
                        <Hash className="w-5 h-5 text-pink-500" /> হ্যাশট্যাগ (১৫টি)
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {result.metadata.hashtags.map((tag, i) => (
                        <span key={i} className="px-3 py-1 bg-pink-500/10 border border-pink-500/20 rounded-full text-sm text-pink-400">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold flex items-center gap-2">
                        <Tag className="w-5 h-5 text-blue-500" /> ট্যাগ (২০টি)
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {result.metadata.tags.map((tag, i) => (
                        <span key={i} className="px-3 py-1 bg-blue-500/10 border border-blue-500/20 rounded-full text-sm text-blue-400">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Captions */}
                <div className="space-y-3">
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-500" /> ভিডিও ক্যাপশন (টাইমস্ট্যাম্প সহ)
                  </h3>
                  <div className="bg-[#121212] border border-white/5 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-white/5">
                          <th className="px-4 py-3 text-sm font-bold text-gray-400">সময়</th>
                          <th className="px-4 py-3 text-sm font-bold text-gray-400">ক্যাপশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {result.metadata.captions.map((cap, i) => (
                          <tr key={i} className="hover:bg-white/5 transition-colors">
                            <td className="px-4 py-3 text-sm font-mono text-purple-400">{cap.time}</td>
                            <td className="px-4 py-3 text-sm">{cap.text}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-12 mt-20">
        <div className="max-w-7xl mx-auto px-6 text-center space-y-4">
          <p className="text-gray-500 text-sm">
            © 2026 AI Video Automator. Powered by Akash.
          </p>
          <p className="text-xs text-gray-600">
            Using Gemini 3.1 & Pexels Free Stock API.
          </p>
        </div>
      </footer>
    </div>
  );
}
