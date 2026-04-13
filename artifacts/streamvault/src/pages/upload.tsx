import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { UploadCloud, FileVideo, X, CheckCircle2, AlertCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBytes } from "@/lib/format";
import { getListVideosQueryKey, getGetRecentVideosQueryKey, getGetVideoStatsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";

const uploadSchema = z.object({
  title: z.string().min(1, "Title is required").max(100),
  description: z.string().max(500).optional(),
  genre: z.string().max(50).optional(),
});

type UploadFormValues = z.infer<typeof uploadSchema>;

export default function Upload() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadState, setUploadState] = useState<"idle" | "uploading" | "processing" | "success" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [uploadSpeed, setUploadSpeed] = useState<number>(0); // bytes per second
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null); // seconds
  const [errorMessage, setErrorMessage] = useState("");

  const form = useForm<UploadFormValues>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      title: "",
      description: "",
      genre: "",
    }
  });

  const VALID_VIDEO_EXTENSIONS = [
    ".mp4", ".mkv", ".webm", ".avi", ".mov", ".flv",
    ".wmv", ".mpg", ".mpeg", ".m4v", ".ts", ".ogv", ".3gp",
  ];

  const isValidVideoFile = (f: File) => {
    if (f.type.startsWith("video/")) return true;
    // Fallback: check extension (MKV often comes as application/octet-stream)
    const ext = "." + f.name.split(".").pop()?.toLowerCase();
    return VALID_VIDEO_EXTENSIONS.includes(ext);
  };

  const handleFileSelect = (selectedFile: File | null) => {
    if (selectedFile) {
      if (!isValidVideoFile(selectedFile)) {
        setErrorMessage("Please select a valid video file (MP4, MKV, AVI, MOV, WebM, etc.).");
        return;
      }
      setFile(selectedFile);
      setErrorMessage("");
      // Auto-fill title from filename without extension
      const titleWithoutExt = selectedFile.name.replace(/\.[^/.]+$/, "");
      form.setValue("title", titleWithoutExt);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const onSubmit = (data: UploadFormValues) => {
    if (!file) {
      setErrorMessage("Please select a file to upload.");
      return;
    }

    setUploadState("uploading");
    setProgress(0);
    setUploadSpeed(0);
    setTimeRemaining(null);
    setErrorMessage("");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", data.title);
    if (data.description) formData.append("description", data.description);
    if (data.genre) formData.append("genre", data.genre);

    const xhr = new XMLHttpRequest();
    let startTime = Date.now();
    let lastLoaded = 0;
    let lastTime = startTime;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percentComplete = (event.loaded / event.total) * 100;
        setProgress(percentComplete);

        const currentTime = Date.now();
        const timeDiff = (currentTime - lastTime) / 1000; // in seconds

        if (timeDiff > 0.5) { // update speed every half second
          const bytesLoaded = event.loaded - lastLoaded;
          const speed = bytesLoaded / timeDiff;
          setUploadSpeed(speed);

          const bytesRemaining = event.total - event.loaded;
          setTimeRemaining(speed > 0 ? bytesRemaining / speed : null);

          lastLoaded = event.loaded;
          lastTime = currentTime;
        }

        if (percentComplete === 100) {
          setUploadState("processing");
        }
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        setUploadState("success");
        queryClient.invalidateQueries({ queryKey: getListVideosQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetRecentVideosQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetVideoStatsQueryKey() });
        
        setTimeout(() => {
          setLocation("/library");
        }, 1500);
      } else {
        setUploadState("error");
        setErrorMessage(xhr.responseText || "Upload failed. Please try again.");
      }
    };

    xhr.onerror = () => {
      setUploadState("error");
      setErrorMessage("Network error occurred. Please check your connection.");
    };

    xhr.open("POST", "/api/videos/upload");
    xhr.send(formData);
  };

  const formatSpeed = (bytesPerSecond: number) => {
    return `${formatBytes(bytesPerSecond)}/s`;
  };

  const formatTimeRemaining = (seconds: number | null) => {
    if (seconds === null || !isFinite(seconds) || seconds < 0) return "Calculating...";
    if (seconds < 60) return `${Math.ceil(seconds)}s remaining`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.ceil(seconds % 60);
    return `${minutes}m ${remainingSeconds}s remaining`;
  };

  const isUploading = uploadState === "uploading" || uploadState === "processing";

  return (
    <div className="container max-w-4xl mx-auto py-10 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Upload Video</h1>
        <p className="text-muted-foreground">Add new content to your personal streaming library.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_350px] gap-8 items-start">
        {/* Left Col: Dropzone or Progress */}
        <div className="space-y-6">
          {!file || uploadState === "idle" || uploadState === "error" ? (
            <div 
              className={`
                border-2 border-dashed rounded-xl p-12 text-center transition-all duration-200 
                flex flex-col items-center justify-center min-h-[300px]
                ${isDragging 
                  ? "border-primary bg-primary/5 shadow-[0_0_30px_rgba(249,115,22,0.1)]" 
                  : "border-border hover:border-primary/50 hover:bg-card"
                }
              `}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onClick={() => !file && fileInputRef.current?.click()}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
                accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.mpg,.mpeg,.m4v,.ts,.ogv,.3gp"
                className="hidden"
              />
              
              {file ? (
                <div className="flex flex-col items-center gap-4 w-full">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <FileVideo className="w-8 h-8" />
                  </div>
                  <div className="space-y-1 w-full max-w-xs">
                    <p className="font-semibold text-foreground truncate px-4">{file.name}</p>
                    <p className="text-sm text-muted-foreground">{formatBytes(file.size)}</p>
                  </div>
                  <div className="flex gap-3 mt-4">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={(e) => { e.stopPropagation(); setFile(null); form.reset(); }}
                    >
                      Clear
                    </Button>
                    <Button 
                      type="button" 
                      onClick={(e) => { e.stopPropagation(); form.handleSubmit(onSubmit)(); }}
                      className="bg-primary hover:bg-primary/90"
                    >
                      Start Upload
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 cursor-pointer">
                  <div className="w-20 h-20 rounded-full bg-card border flex items-center justify-center text-muted-foreground group-hover:text-primary transition-colors">
                    <UploadCloud className="w-10 h-10" />
                  </div>
                  <div>
                    <p className="text-lg font-semibold mb-1">Drag and drop video here</p>
                    <p className="text-sm text-muted-foreground">or click to browse files</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-4 border border-border rounded px-2 py-1">
                    MP4, MKV, AVI, MOV, WebM, and more — up to 10GB
                  </p>
                </div>
              )}
            </div>
          ) : (
            <Card className="border-border bg-card">
              <CardContent className="pt-6">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                    {uploadState === "success" ? <CheckCircle2 className="w-6 h-6 text-green-500" /> : <FileVideo className="w-6 h-6" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{file.name}</p>
                    <p className="text-sm text-muted-foreground">{formatBytes(file.size)}</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-sm font-medium">
                      {uploadState === "processing" ? "Saved! Transcoding to 480p / 720p / 1080p in background..." :
                       uploadState === "success" ? "Upload complete! Transcoding will continue in background." :
                       `Uploading... ${Math.round(progress)}%`}
                    </span>
                    {uploadState === "uploading" && (
                      <span className="text-xs text-muted-foreground font-mono">
                        {formatSpeed(uploadSpeed)}
                      </span>
                    )}
                  </div>
                  
                  <Progress 
                    value={progress} 
                    className="h-3"
                    indicatorClassName={
                      uploadState === "success" ? "bg-green-500" : 
                      uploadState === "processing" ? "bg-primary animate-pulse" : "bg-primary"
                    }
                  />

                  {uploadState === "uploading" && (
                    <div className="flex justify-between text-xs text-muted-foreground pt-1">
                      <span>{formatBytes((progress / 100) * file.size)} uploaded</span>
                      <span>{formatTimeRemaining(timeRemaining)}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {errorMessage && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-destructive/10 text-destructive border border-destructive/20 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p>{errorMessage}</p>
            </div>
          )}
        </div>

        {/* Right Col: Metadata Form */}
        <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-4">Video Details</h2>
          <form id="upload-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title <span className="text-destructive">*</span></Label>
              <Input 
                id="title" 
                placeholder="Awesome Video Title" 
                disabled={isUploading}
                {...form.register("title")}
                className="bg-background"
              />
              {form.formState.errors.title && (
                <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="genre">Genre / Category</Label>
              <Input 
                id="genre" 
                placeholder="e.g. Action, Anime, Sci-Fi" 
                disabled={isUploading}
                {...form.register("genre")}
                className="bg-background"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea 
                id="description" 
                placeholder="What is this video about?" 
                rows={4}
                disabled={isUploading}
                {...form.register("description")}
                className="bg-background resize-none"
              />
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
