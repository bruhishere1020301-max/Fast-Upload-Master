import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, Link, useLocation } from "wouter";
import {
  ArrowLeft, Eye, Calendar, HardDrive, Info, Edit, Trash2, MoreVertical,
  Loader2, CheckCircle2, AlertCircle, Clapperboard, Tv2, Film,
  MessageCircle, Send, Clock, ChevronRight,
} from "lucide-react";
import {
  useGetVideo,
  useIncrementView,
  useListVideos,
  useUpdateVideo,
  useDeleteVideo,
  useGetTranscodeStatus,
  useListChatMessages,
  usePostChatMessage,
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
import { Input } from "@/components/ui/input";
import { useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuLabel,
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

interface QualityOption { label: string; src: string; height: number; }

function TranscodeStatusIcon({ status }: { status: string }) {
  if (status === "done") return <CheckCircle2 className="w-4 h-4 text-green-500" />;
  if (status === "error") return <AlertCircle className="w-4 h-4 text-destructive" />;
  return <Loader2 className="w-4 h-4 text-primary animate-spin" />;
}

function TranscodeStatusLabel({ status, qualities }: { status: string; qualities?: { quality: string }[] }) {
  if (status === "done") {
    const qs = qualities?.map((q) => q.quality).join(", ") || "Original";
    return <span className="text-green-500 text-xs">Done — {qs}</span>;
  }
  if (status === "error") return <span className="text-destructive text-xs">Transcode failed</span>;
  if (status === "processing") return <span className="text-primary text-xs animate-pulse">Transcoding…</span>;
  return <span className="text-muted-foreground text-xs">Queued</span>;
}

function ChatWidget({ videoId }: { videoId: number }) {
  const [username, setUsername] = useState(() => localStorage.getItem("sv_chat_username") || "");
  const [message, setMessage] = useState("");
  const [lastId, setLastId] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const postMessage = usePostChatMessage();

  const { data: messages, refetch } = useListChatMessages(videoId, undefined, {
    query: { refetchInterval: 3000 },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    const user = username.trim() || "Anonymous";
    if (!trimmed) return;
    localStorage.setItem("sv_chat_username", user);
    postMessage.mutate(
      { id: videoId, data: { username: user, message: trimmed } },
      { onSuccess: () => { setMessage(""); refetch(); } },
    );
  };

  const colors = ["text-orange-400", "text-sky-400", "text-emerald-400", "text-violet-400", "text-pink-400", "text-yellow-400"];
  const userColor = (name: string) => colors[name.charCodeAt(0) % colors.length];

  return (
    <div className="bg-card border border-border/50 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border/50 bg-card/80">
        <MessageCircle className="w-4 h-4 text-primary" />
        <h3 className="font-semibold text-sm">Live Chat</h3>
        <span className="text-xs text-muted-foreground ml-auto">{messages?.length ?? 0} messages</span>
      </div>

      <div className="h-72 overflow-y-auto p-4 space-y-2 scroll-smooth">
        {!messages || messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <MessageCircle className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-sm">No messages yet. Start the conversation!</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="flex gap-2 items-start group">
              <div className="shrink-0 w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs font-bold mt-0.5">
                {msg.username.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className={`text-xs font-bold ${userColor(msg.username)}`}>{msg.username}</span>
                  <span className="text-[10px] text-muted-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <p className="text-sm text-foreground/90 break-words leading-snug">{msg.message}</p>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="border-t border-border/50 p-3 space-y-2">
        <Input
          placeholder="Your name"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="h-8 text-xs bg-background"
          maxLength={30}
        />
        <div className="flex gap-2">
          <Input
            placeholder="Say something..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="flex-1 h-9 text-sm bg-background"
            maxLength={300}
          />
          <Button type="submit" size="sm" className="h-9 px-3" disabled={!message.trim() || postMessage.isPending}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </form>
    </div>
  );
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

  const isTranscoding = video?.transcodeStatus === "pending" || video?.transcodeStatus === "processing";
  const { data: transcodeStatus } = useGetTranscodeStatus(id, {
    query: {
      enabled: !!id && isTranscoding,
      refetchInterval: 4000,
      refetchIntervalInBackground: false,
    },
  });

  useEffect(() => {
    if (transcodeStatus?.transcodeStatus === "done") {
      queryClient.setQueryData(getGetVideoQueryKey(id), transcodeStatus);
    }
  }, [transcodeStatus, id, queryClient]);

  const currentVideo = (transcodeStatus?.transcodeStatus === "done" ? transcodeStatus : null) ?? video;

  const qualityOptions: QualityOption[] = (() => {
    const opts: QualityOption[] = [];
    if (currentVideo?.qualities && currentVideo.qualities.length > 0) {
      const sorted = [...currentVideo.qualities].sort((a, b) => b.height - a.height);
      for (const q of sorted) {
        opts.push({ label: q.quality, src: `/uploads/${q.filename}`, height: q.height });
      }
    }
    if (currentVideo?.filename) {
      opts.push({ label: "Original", src: `/uploads/${currentVideo.filename}`, height: 0 });
    }
    return opts;
  })();

  useEffect(() => {
    if (qualityOptions.length > 0 && selectedQuality === null) {
      setSelectedQuality(qualityOptions[0].label);
    }
  }, [qualityOptions, selectedQuality]);

  const currentSrc = selectedQuality
    ? qualityOptions.find((q) => q.label === selectedQuality)?.src ?? qualityOptions[0]?.src
    : qualityOptions[0]?.src;

  const [savedTime, setSavedTime] = useState(0);
  const handleQualityChange = useCallback((label: string) => {
    if (videoRef.current) setSavedTime(videoRef.current.currentTime);
    setSelectedQuality(label);
  }, []);

  const handleVideoLoaded = useCallback(() => {
    if (videoRef.current && savedTime > 0) {
      videoRef.current.currentTime = savedTime;
      videoRef.current.play().catch(() => {});
    }
  }, [savedTime]);

  // Related videos — prefer series episodes, fall back to genre
  const { data: seriesEpisodes } = useListVideos(
    { seriesId: currentVideo?.seriesId ?? undefined },
    { query: { enabled: !!currentVideo?.seriesId } },
  );
  const { data: genreVideos } = useListVideos(
    { genre: video?.genre || undefined },
    { query: { enabled: !!video?.genre && !currentVideo?.seriesId } },
  );

  const isInSeries = !!currentVideo?.seriesId;
  const relatedList = isInSeries
    ? (seriesEpisodes?.filter((v) => v.id !== id) ?? [])
    : (genreVideos?.filter((v) => v.id !== id).slice(0, 6) ?? []);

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
          toast({ title: "Update failed", variant: "destructive" });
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
          toast({ title: "Video deleted" });
          setLocation("/library");
        },
        onError: () => {
          toast({ title: "Delete failed", variant: "destructive" });
          setIsDeleteDialogOpen(false);
        },
      },
    );
  };

  if (error) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center text-center p-4">
        <h1 className="text-2xl font-bold mb-2">Video not found</h1>
        <p className="text-muted-foreground mb-6">This video doesn't exist or has been removed.</p>
        <Link href="/library" className="text-primary hover:underline flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" /> Back to Library
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black">
      {/* Player */}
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

        {/* Quality selector overlay */}
        {qualityOptions.length > 1 && currentVideo?.transcodeStatus === "done" && (
          <div className="absolute bottom-14 right-4 z-10">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="bg-black/70 border-white/20 text-white hover:bg-black/90 hover:text-white text-xs px-3 py-1 h-7 backdrop-blur-sm">
                  {selectedQuality || "Quality"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-black/90 border-white/10">
                {qualityOptions.map((q) => (
                  <DropdownMenuItem
                    key={q.label}
                    onClick={() => handleQualityChange(q.label)}
                    className={`text-sm cursor-pointer ${selectedQuality === q.label ? "text-primary font-semibold" : "text-white/80"}`}
                  >
                    {q.label}
                    {q.height > 0 && <span className="ml-2 text-xs text-white/40">{q.height}p</span>}
                    {selectedQuality === q.label && <CheckCircle2 className="w-3 h-3 ml-auto text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="container max-w-[1600px] mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main info */}
          <div className="lg:col-span-2 space-y-6">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="w-3/4 h-10" />
                <Skeleton className="w-1/2 h-6" />
              </div>
            ) : currentVideo ? (
              <>
                {/* Title row */}
                <div className="flex justify-between items-start gap-4">
                  <div className="min-w-0 flex-1">
                    {currentVideo.seriesId && (
                      <Link href={`/series/${currentVideo.seriesId}`} className="inline-flex items-center gap-1.5 text-primary text-sm mb-2 hover:underline">
                        <Tv2 className="w-3.5 h-3.5" />
                        {currentVideo.seasonNumber && currentVideo.seasonNumber > 1 ? `Season ${currentVideo.seasonNumber} · ` : ""}
                        Episode {currentVideo.episodeNumber ?? "?"}
                        <ChevronRight className="w-3 h-3" />
                      </Link>
                    )}
                    <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">{currentVideo.title}</h1>
                  </div>

                  {/* ——— Three-dot menu ——— */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full">
                        <MoreVertical className="h-5 w-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      {/* Transcode status section */}
                      <DropdownMenuLabel className="text-xs text-muted-foreground font-normal pb-0">Video Quality</DropdownMenuLabel>
                      <div className="flex items-center gap-2 px-2 py-2">
                        <TranscodeStatusIcon status={currentVideo.transcodeStatus} />
                        <TranscodeStatusLabel status={currentVideo.transcodeStatus} qualities={currentVideo.qualities} />
                      </div>
                      {currentVideo.transcodeStatus === "processing" && (
                        <div className="px-2 pb-2">
                          <div className="h-1 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-primary rounded-full animate-pulse w-2/3" />
                          </div>
                        </div>
                      )}
                      {currentVideo.transcodeStatus === "error" && currentVideo.transcodeError && (
                        <p className="px-2 pb-2 text-xs text-muted-foreground line-clamp-2">{currentVideo.transcodeError}</p>
                      )}
                      <DropdownMenuSeparator />
                      {/* Actions */}
                      <DropdownMenuItem className="gap-2 cursor-pointer" onClick={() => setIsEditDialogOpen(true)}>
                        <Edit className="w-4 h-4" /> Edit Details
                      </DropdownMenuItem>
                      {currentVideo.seriesId && (
                        <DropdownMenuItem asChild className="gap-2 cursor-pointer">
                          <Link href={`/series/${currentVideo.seriesId}`}>
                            <Tv2 className="w-4 h-4" /> View Series
                          </Link>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                        onClick={() => setIsDeleteDialogOpen(true)}
                      >
                        <Trash2 className="w-4 h-4" /> Delete Video
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Meta badges */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2 text-foreground">
                    <Eye className="w-5 h-5 text-primary" />
                    <span className="font-medium text-base">{currentVideo.viewCount.toLocaleString()} views</span>
                  </div>
                  <div className="flex items-center gap-2"><Calendar className="w-4 h-4" />{formatDate(currentVideo.createdAt)}</div>
                  {currentVideo.genre && (
                    <Badge variant="outline" className="border-primary/30 text-primary bg-primary/5">{currentVideo.genre}</Badge>
                  )}
                  {currentVideo.transcodeStatus === "done" && currentVideo.qualities && currentVideo.qualities.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {currentVideo.qualities.map((q) => (
                        <Badge key={q.quality} variant="secondary" className="text-[10px] px-1.5 py-0 h-5 bg-primary/10 text-primary border-0">{q.quality}</Badge>
                      ))}
                    </div>
                  )}
                </div>

                {/* Description card */}
                <div className="bg-card/50 border border-border/50 rounded-xl p-6 backdrop-blur-sm">
                  <h3 className="font-medium flex items-center gap-2 mb-3 text-foreground"><Info className="w-4 h-4 text-primary" /> Description</h3>
                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">{currentVideo.description || "No description provided."}</p>
                  <Separator className="my-6 opacity-50" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1">File Name</p>
                      <p className="font-medium truncate" title={currentVideo.filename}>{currentVideo.filename}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1">Size</p>
                      <p className="font-medium flex items-center gap-1"><HardDrive className="w-3.5 h-3.5" /> {formatBytes(currentVideo.fileSize)}</p>
                    </div>
                    {currentVideo.duration && (
                      <div>
                        <p className="text-muted-foreground mb-1">Duration</p>
                        <p className="font-medium">{formatDuration(currentVideo.duration)}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Chat */}
                <ChatWidget videoId={id} />
              </>
            ) : null}
          </div>

          {/* Related / Episodes */}
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
              {isInSeries ? <><Tv2 className="w-5 h-5 text-primary" /> More Episodes</> : <><Film className="w-5 h-5 text-primary" /> Related</>}
            </h3>
            <div className="flex flex-col gap-3">
              {!isLoading && relatedList.length === 0 ? (
                <p className="text-muted-foreground text-sm">No related videos found.</p>
              ) : (
                relatedList.map((relatedVideo) => (
                  <Link key={relatedVideo.id} href={`/watch/${relatedVideo.id}`} className="group flex gap-3 bg-card/30 hover:bg-card p-2 rounded-xl transition-colors border border-transparent hover:border-border/50">
                    <div className="w-36 aspect-video rounded-lg overflow-hidden bg-muted relative shrink-0">
                      {relatedVideo.thumbnailUrl ? (
                        <img src={relatedVideo.thumbnailUrl} alt={relatedVideo.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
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
                      {isInSeries && relatedVideo.episodeNumber && (
                        <span className="text-[10px] font-bold text-primary mb-0.5">
                          {relatedVideo.seasonNumber && relatedVideo.seasonNumber > 1 ? `S${relatedVideo.seasonNumber} · ` : ""}E{relatedVideo.episodeNumber}
                        </span>
                      )}
                      <h4 className="font-medium text-sm line-clamp-2 group-hover:text-primary transition-colors leading-snug">{relatedVideo.title}</h4>
                      <div className="mt-auto flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="w-3 h-3" />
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
            <DialogDescription>Update the metadata for this video.</DialogDescription>
          </DialogHeader>
          <form id="edit-video-form" onSubmit={form.handleSubmit(handleEdit)} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-title">Title <span className="text-destructive">*</span></Label>
              <Input id="edit-title" {...form.register("title")} />
              {form.formState.errors.title && <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>}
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
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} disabled={updateVideo.isPending}>Cancel</Button>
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
            <AlertDialogTitle>Delete this video?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes <span className="font-medium text-foreground">"{currentVideo?.title}"</span> and removes its files from the server. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteVideo.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete(); }}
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
