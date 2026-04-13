import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, Link, useLocation } from "wouter";
import { ArrowLeft, Eye, Calendar, HardDrive, Info, Edit, Trash2, MoreVertical, Loader2, CheckCircle2, AlertCircle, Clapperboard } from "lucide-react";
import {
  useGetVideo,
  useIncrementView,
  useListVideos,
  useUpdateVideo,
  useDeleteVideo,
  useGetTranscodeStatus,
  getGetVideoQueryKey,
  getListVideosQueryKey,
  getGetRecentVideosQueryKey,
  getGetVideoStatsQueryKey,
} from "@workspace/api-client-react";
import { formatBytes, formatDuration, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useToast } from "@/hooks/use-toast";

const editSchema = z.object({
  title: z.string().min(1, "Title is required").max(100),
  description: z.string().max(500).optional(),
  genre: z.string().max(50).optional(),
});

type EditFormValues = z.infer<typeof editSchema>;

interface QualityOption {
  label: string;
  src: string;
  height: number;
}

function TranscodeStatusBanner({ status, error }: { status: string; error?: string | null }) {
  if (status === "done") return null;

  if (status === "error") {
    return (
      <div className="flex items-center gap-3 px-4 py-3 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded-lg mb-4">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>Transcoding failed: {error || "Unknown error"}. The original file can still be played.</span>
      </div>
    );
  }

  if (status === "pending" || status === "processing") {
    return (
      <div className="flex items-center gap-3 px-4 py-3 bg-primary/10 border border-primary/20 text-primary text-sm rounded-lg mb-4">
        <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
        <span>
          {status === "pending"
            ? "Transcoding queued — multiple quality versions will be available shortly."
            : "Transcoding in progress — quality options will appear once complete."}
        </span>
      </div>
    );
  }

  return null;
}

export default function Watch() {
  const params = useParams();
  const id = parseInt(params.id || "0", 10);
  const [, setLocation] = useLocation();
  const incrementView = useIncrementView();
  const updateVideo = useUpdateVideo();
  const deleteVideo = useDeleteVideo();
  const viewedRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState<string | null>(null);

  const { data: video, isLoading, error } = useGetVideo(id, { query: { enabled: !!id } });

  // Poll transcode status while it is not done/error
  const isTranscoding = video?.transcodeStatus === "pending" || video?.transcodeStatus === "processing";
  const { data: transcodeStatus } = useGetTranscodeStatus(id, {
    query: {
      enabled: !!id && isTranscoding,
      refetchInterval: 4000,
      refetchIntervalInBackground: false,
    },
  });

  // When transcode finishes, update the video in cache
  useEffect(() => {
    if (transcodeStatus && transcodeStatus.transcodeStatus === "done") {
      queryClient.setQueryData(getGetVideoQueryKey(id), transcodeStatus);
    }
  }, [transcodeStatus, id, queryClient]);

  // Get the current most up-to-date video data (merge transcoding updates)
  const currentVideo = (transcodeStatus?.transcodeStatus === "done" ? transcodeStatus : null) ?? video;

  // Build quality options from transcoded versions
  const qualityOptions: QualityOption[] = (() => {
    const opts: QualityOption[] = [];
    if (currentVideo?.qualities && currentVideo.qualities.length > 0) {
      // Sort: highest quality first
      const sorted = [...currentVideo.qualities].sort((a, b) => b.height - a.height);
      for (const q of sorted) {
        opts.push({
          label: q.quality,
          src: `/uploads/${q.filename}`,
          height: q.height,
        });
      }
    }
    // Always add original as fallback
    if (currentVideo?.filename) {
      opts.push({
        label: "Original",
        src: `/uploads/${currentVideo.filename}`,
        height: 0,
      });
    }
    return opts;
  })();

  // Auto-select best quality when options become available
  useEffect(() => {
    if (qualityOptions.length > 0 && selectedQuality === null) {
      setSelectedQuality(qualityOptions[0].label);
    }
  }, [qualityOptions, selectedQuality]);

  const currentSrc = selectedQuality
    ? qualityOptions.find((q) => q.label === selectedQuality)?.src ?? qualityOptions[0]?.src
    : qualityOptions[0]?.src;

  // Remember playback position when switching quality
  const [savedTime, setSavedTime] = useState(0);
  const handleQualityChange = useCallback(
    (label: string) => {
      if (videoRef.current) {
        setSavedTime(videoRef.current.currentTime);
      }
      setSelectedQuality(label);
    },
    [],
  );

  // Restore playback position after src changes
  const handleVideoLoaded = useCallback(() => {
    if (videoRef.current && savedTime > 0) {
      videoRef.current.currentTime = savedTime;
      videoRef.current.play().catch(() => {});
    }
  }, [savedTime]);

  // Related videos
  const { data: relatedVideos } = useListVideos(
    { genre: video?.genre || undefined },
    { query: { enabled: !!video?.genre } },
  );

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    values: {
      title: video?.title || "",
      description: video?.description || "",
      genre: video?.genre || "",
    },
  });

  useEffect(() => {
    if (id && !viewedRef.current) {
      viewedRef.current = true;
      incrementView.mutate({ id });
    }
  }, [id, incrementView]);

  const handleEdit = (data: EditFormValues) => {
    updateVideo.mutate(
      { id, data },
      {
        onSuccess: (updatedVideo) => {
          queryClient.setQueryData(getGetVideoQueryKey(id), updatedVideo);
          queryClient.invalidateQueries({ queryKey: getListVideosQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentVideosQueryKey() });
          setIsEditDialogOpen(false);
          toast({ title: "Video updated", description: "Details saved successfully." });
        },
        onError: () => {
          toast({ title: "Update failed", description: "There was an error updating the video.", variant: "destructive" });
        },
      },
    );
  };

  const handleDelete = () => {
    deleteVideo.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListVideosQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentVideosQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetVideoStatsQueryKey() });
          toast({ title: "Video deleted", description: "The video has been removed from your library." });
          setLocation("/library");
        },
        onError: () => {
          toast({ title: "Delete failed", description: "There was an error deleting the video.", variant: "destructive" });
          setIsDeleteDialogOpen(false);
        },
      },
    );
  };

  if (error) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center text-center p-4">
        <h1 className="text-2xl font-bold mb-2">Video not found</h1>
        <p className="text-muted-foreground mb-6">The video you're looking for doesn't exist or has been removed.</p>
        <Link href="/library" className="text-primary hover:underline flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" /> Back to Library
        </Link>
      </div>
    );
  }

  const relatedList = relatedVideos?.filter((v) => v.id !== id).slice(0, 6) || [];

  return (
    <div className="min-h-screen bg-black">
      {/* Player Section */}
      <div className="w-full bg-black aspect-video max-h-[85vh] relative flex items-center justify-center border-b border-border/30">
        {isLoading ? (
          <Skeleton className="w-full h-full rounded-none" />
        ) : currentSrc ? (
          <video
            ref={videoRef}
            key={currentSrc}
            className="w-full h-full outline-none"
            controls
            autoPlay
            poster={currentVideo?.thumbnailUrl || undefined}
            src={currentSrc}
            onLoadedData={handleVideoLoaded}
          >
            Your browser does not support the video tag.
          </video>
        ) : (
          <div className="flex flex-col items-center justify-center gap-4 text-muted-foreground">
            <Clapperboard className="w-16 h-16 opacity-30" />
            <p className="text-sm">Video not available</p>
          </div>
        )}

        {/* Quality Selector — overlaid bottom-right inside player */}
        {qualityOptions.length > 1 && currentVideo?.transcodeStatus === "done" && (
          <div className="absolute bottom-14 right-4 z-10">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="bg-black/70 border-white/20 text-white hover:bg-black/90 hover:text-white text-xs px-3 py-1 h-7 backdrop-blur-sm"
                >
                  {selectedQuality || "Quality"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-black/90 border-white/10">
                {qualityOptions.map((q) => (
                  <DropdownMenuItem
                    key={q.label}
                    onClick={() => handleQualityChange(q.label)}
                    className={`text-sm cursor-pointer ${
                      selectedQuality === q.label ? "text-primary font-semibold" : "text-white/80"
                    }`}
                  >
                    {q.label}
                    {q.height > 0 && (
                      <span className="ml-2 text-xs text-white/40">{q.height}p</span>
                    )}
                    {selectedQuality === q.label && (
                      <CheckCircle2 className="w-3 h-3 ml-auto text-primary" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Content Section */}
      <div className="container max-w-[1600px] mx-auto px-4 py-8">
        {/* Transcode status banner */}
        {currentVideo && (
          <TranscodeStatusBanner
            status={currentVideo.transcodeStatus}
            error={currentVideo.transcodeError}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Info */}
          <div className="lg:col-span-2 space-y-6">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="w-3/4 h-10" />
                <div className="flex gap-4">
                  <Skeleton className="w-24 h-6" />
                  <Skeleton className="w-24 h-6" />
                </div>
                <Skeleton className="w-full h-32" />
              </div>
            ) : currentVideo ? (
              <>
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">{currentVideo.title}</h1>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                          <MoreVertical className="h-5 w-5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setIsEditDialogOpen(true)}>
                          <Edit className="w-4 h-4 mr-2" /> Edit Details
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setIsDeleteDialogOpen(true)}
                        >
                          <Trash2 className="w-4 h-4 mr-2" /> Delete Video
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground mb-6">
                    <div className="flex items-center gap-2 text-foreground">
                      <Eye className="w-5 h-5 text-primary" />
                      <span className="font-medium text-base">{currentVideo.viewCount.toLocaleString()} views</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4" />
                      {formatDate(currentVideo.createdAt)}
                    </div>
                    {currentVideo.genre && (
                      <Badge variant="outline" className="border-primary/30 text-primary bg-primary/5">
                        {currentVideo.genre}
                      </Badge>
                    )}
                    {/* Available qualities */}
                    {currentVideo.transcodeStatus === "done" && currentVideo.qualities && currentVideo.qualities.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        {currentVideo.qualities.map((q) => (
                          <Badge
                            key={q.quality}
                            variant="secondary"
                            className="text-[10px] px-1.5 py-0 h-5 bg-primary/10 text-primary border-0"
                          >
                            {q.quality}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-card/50 border border-border/50 rounded-xl p-6 backdrop-blur-sm">
                  <h3 className="font-medium flex items-center gap-2 mb-3 text-foreground">
                    <Info className="w-4 h-4 text-primary" /> Description
                  </h3>
                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {currentVideo.description || "No description provided."}
                  </p>

                  <Separator className="my-6 opacity-50" />

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1">File Name</p>
                      <p className="font-medium truncate" title={currentVideo.filename}>
                        {currentVideo.filename}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1">Size</p>
                      <p className="font-medium flex items-center gap-1">
                        <HardDrive className="w-3.5 h-3.5" /> {formatBytes(currentVideo.fileSize)}
                      </p>
                    </div>
                    {currentVideo.duration && (
                      <div>
                        <p className="text-muted-foreground mb-1">Duration</p>
                        <p className="font-medium">{formatDuration(currentVideo.duration)}</p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Related Content */}
          <div className="space-y-6">
            <h3 className="text-xl font-bold text-foreground">Related Content</h3>
            <div className="flex flex-col gap-4">
              {!isLoading && relatedList.length === 0 ? (
                <p className="text-muted-foreground text-sm">No related videos found.</p>
              ) : (
                relatedList.map((relatedVideo) => (
                  <Link
                    key={relatedVideo.id}
                    href={`/watch/${relatedVideo.id}`}
                    className="group flex gap-4 bg-card/30 hover:bg-card p-2 rounded-lg transition-colors"
                  >
                    <div className="w-40 aspect-video rounded-md overflow-hidden bg-muted relative shrink-0">
                      {relatedVideo.thumbnailUrl ? (
                        <img
                          src={relatedVideo.thumbnailUrl}
                          alt={relatedVideo.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-background">
                          <Eye className="w-6 h-6 text-primary/30" />
                        </div>
                      )}
                      {relatedVideo.duration && (
                        <div className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] px-1.5 rounded">
                          {formatDuration(relatedVideo.duration)}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col py-1 min-w-0">
                      <h4 className="font-medium text-sm line-clamp-2 group-hover:text-primary transition-colors leading-snug">
                        {relatedVideo.title}
                      </h4>
                      <div className="mt-auto flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{relatedVideo.viewCount} views</span>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Video Details</DialogTitle>
            <DialogDescription>Make changes to your video's metadata.</DialogDescription>
          </DialogHeader>
          <form id="edit-video-form" onSubmit={form.handleSubmit(handleEdit)} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-title">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input id="edit-title" {...form.register("title")} />
              {form.formState.errors.title && (
                <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-genre">Genre / Category</Label>
              <Input id="edit-genre" {...form.register("genre")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea id="edit-description" rows={4} {...form.register("description")} className="resize-none" />
            </div>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} disabled={updateVideo.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="edit-video-form" disabled={updateVideo.isPending}>
              {updateVideo.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the video "{currentVideo?.title}" and remove its
              file from the server.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteVideo.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteVideo.isPending}
            >
              {deleteVideo.isPending ? "Deleting..." : "Delete Video"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
