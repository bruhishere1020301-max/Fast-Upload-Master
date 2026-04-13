import { useEffect, useRef, useState } from "react";
import { useParams, Link, useLocation } from "wouter";
import { ArrowLeft, Eye, Calendar, HardDrive, Info, Edit, Trash2, MoreVertical } from "lucide-react";
import { useGetVideo, useIncrementView, useListVideos, useUpdateVideo, useDeleteVideo, getGetVideoQueryKey, getListVideosQueryKey, getGetRecentVideosQueryKey, getGetVideoStatsQueryKey } from "@workspace/api-client-react";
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

export default function Watch() {
  const params = useParams();
  const id = parseInt(params.id || "0", 10);
  const [, setLocation] = useLocation();
  const incrementView = useIncrementView();
  const updateVideo = useUpdateVideo();
  const deleteVideo = useDeleteVideo();
  const viewedRef = useRef(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const { data: video, isLoading, error } = useGetVideo(id, { query: { enabled: !!id } });
  
  // Get related videos based on genre, excluding current
  const { data: relatedVideos } = useListVideos(
    { genre: video?.genre || undefined },
    { query: { enabled: !!video?.genre } }
  );

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    values: {
      title: video?.title || "",
      description: video?.description || "",
      genre: video?.genre || "",
    }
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
          toast({
            title: "Video updated",
            description: "The video details have been successfully updated.",
          });
        },
        error: () => {
          toast({
            title: "Update failed",
            description: "There was an error updating the video.",
            variant: "destructive",
          });
        }
      }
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
          toast({
            title: "Video deleted",
            description: "The video has been successfully removed from your library.",
          });
          setLocation("/library");
        },
        error: () => {
          toast({
            title: "Delete failed",
            description: "There was an error deleting the video.",
            variant: "destructive",
          });
          setIsDeleteDialogOpen(false);
        }
      }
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

  const relatedList = relatedVideos?.filter(v => v.id !== id).slice(0, 6) || [];

  return (
    <div className="min-h-screen bg-black">
      {/* Player Section - Full width/Cinematic */}
      <div className="w-full bg-black aspect-video max-h-[85vh] relative flex items-center justify-center border-b border-border/30">
        {isLoading ? (
          <Skeleton className="w-full h-full rounded-none" />
        ) : video ? (
          <video
            className="w-full h-full outline-none"
            controls
            autoPlay
            poster={video.thumbnailUrl || undefined}
            src={`/api/videos/${id}/stream`}
          >
            Your browser does not support the video tag.
          </video>
        ) : null}
      </div>

      {/* Content Section */}
      <div className="container max-w-[1600px] mx-auto px-4 py-8">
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
            ) : video ? (
              <>
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">{video.title}</h1>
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
                        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setIsDeleteDialogOpen(true)}>
                          <Trash2 className="w-4 h-4 mr-2" /> Delete Video
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground mb-6">
                    <div className="flex items-center gap-2 text-foreground">
                      <Eye className="w-5 h-5 text-primary" />
                      <span className="font-medium text-base">{video.viewCount.toLocaleString()} views</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4" />
                      {formatDate(video.createdAt)}
                    </div>
                    {video.genre && (
                      <Badge variant="outline" className="border-primary/30 text-primary bg-primary/5">
                        {video.genre}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="bg-card/50 border border-border/50 rounded-xl p-6 backdrop-blur-sm">
                  <h3 className="font-medium flex items-center gap-2 mb-3 text-foreground">
                    <Info className="w-4 h-4 text-primary" /> Description
                  </h3>
                  <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {video.description || "No description provided."}
                  </p>
                  
                  <Separator className="my-6 opacity-50" />
                  
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground mb-1">File Name</p>
                      <p className="font-medium truncate" title={video.filename}>{video.filename}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1">Size</p>
                      <p className="font-medium flex items-center gap-1">
                        <HardDrive className="w-3.5 h-3.5" /> {formatBytes(video.fileSize)}
                      </p>
                    </div>
                    {video.duration && (
                      <div>
                        <p className="text-muted-foreground mb-1">Duration</p>
                        <p className="font-medium">{formatDuration(video.duration)}</p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Up Next / Related */}
          <div className="space-y-6">
            <h3 className="text-xl font-bold text-foreground">Related Content</h3>
            <div className="flex flex-col gap-4">
              {!isLoading && relatedList.length === 0 ? (
                <p className="text-muted-foreground text-sm">No related videos found.</p>
              ) : (
                relatedList.map(relatedVideo => (
                  <Link key={relatedVideo.id} href={`/watch/${relatedVideo.id}`} className="group flex gap-4 bg-card/30 hover:bg-card p-2 rounded-lg transition-colors">
                    <div className="w-40 aspect-video rounded-md overflow-hidden bg-muted relative shrink-0">
                      {relatedVideo.thumbnailUrl ? (
                        <img src={relatedVideo.thumbnailUrl} alt={relatedVideo.title} className="w-full h-full object-cover" />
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
            <DialogDescription>
              Make changes to your video's metadata.
            </DialogDescription>
          </DialogHeader>
          <form id="edit-video-form" onSubmit={form.handleSubmit(handleEdit)} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-title">Title <span className="text-destructive">*</span></Label>
              <Input 
                id="edit-title" 
                {...form.register("title")}
              />
              {form.formState.errors.title && (
                <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-genre">Genre / Category</Label>
              <Input 
                id="edit-genre" 
                {...form.register("genre")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea 
                id="edit-description" 
                rows={4}
                {...form.register("description")}
                className="resize-none"
              />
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
              This action cannot be undone. This will permanently delete the video "{video?.title}" and remove its file from the server.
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
