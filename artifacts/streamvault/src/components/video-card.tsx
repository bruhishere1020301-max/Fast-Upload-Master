import { useState } from "react";
import { Link } from "wouter";
import { PlayCircle, Clock, Eye, HardDrive, Calendar, Trash2 } from "lucide-react";
import type { Video } from "@workspace/api-client-react";
import {
  useDeleteVideo,
  getListVideosQueryKey,
  getGetRecentVideosQueryKey,
  getGetVideoStatsQueryKey,
} from "@workspace/api-client-react";
import { formatBytes, formatDuration, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface VideoCardProps {
  video: Video;
  featured?: boolean;
}

export function VideoCard({ video, featured = false }: VideoCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const deleteVideo = useDeleteVideo();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setConfirmOpen(true);
  };

  const handleConfirmDelete = () => {
    deleteVideo.mutate(
      { id: video.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListVideosQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentVideosQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetVideoStatsQueryKey() });
          toast({ title: "Video deleted", description: `"${video.title}" has been removed from your library.` });
        },
        onError: () => {
          toast({ title: "Delete failed", description: "There was an error deleting the video.", variant: "destructive" });
        },
      },
    );
  };

  return (
    <>
      <Link href={`/watch/${video.id}`} className="group block">
        <div className={`relative overflow-hidden rounded-xl bg-card border border-border/50 hover:border-primary/50 transition-all duration-300 hover-elevate ${featured ? 'aspect-video' : 'aspect-[16/10]'}`}>
          {video.thumbnailUrl ? (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center bg-gradient-to-br from-muted to-background transition-transform duration-500 group-hover:scale-105">
              <div className="text-center p-6">
                <PlayCircle className="h-12 w-12 mx-auto text-primary/50 mb-4" />
                <h3 className="font-medium text-muted-foreground line-clamp-2 max-w-[200px]">{video.title}</h3>
              </div>
            </div>
          )}

          {/* Overlays */}
          <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent opacity-60 group-hover:opacity-80 transition-opacity" />

          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="bg-primary/90 text-primary-foreground rounded-full p-4 transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
              <PlayCircle className="h-8 w-8" />
            </div>
          </div>

          {/* Top-right: genre + duration badges */}
          <div className="absolute top-3 right-3 flex gap-2">
            {video.genre && (
              <Badge variant="default" className="bg-primary/90 hover:bg-primary backdrop-blur-sm shadow-sm">
                {video.genre}
              </Badge>
            )}
            {video.duration && (
              <Badge variant="secondary" className="bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm border-none shadow-sm gap-1">
                <Clock className="h-3 w-3" />
                {formatDuration(video.duration)}
              </Badge>
            )}
          </div>

          {/* Top-left: delete button — visible on hover */}
          <div className="absolute top-3 left-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <Button
              size="icon"
              variant="ghost"
              onClick={handleDeleteClick}
              className="h-8 w-8 bg-black/60 hover:bg-destructive text-white hover:text-white backdrop-blur-sm rounded-full border border-white/10"
              title="Delete video"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Bottom info (Featured) */}
          {featured && (
            <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 md:p-12 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300">
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-2 sm:mb-4 line-clamp-2 drop-shadow-md">
                {video.title}
              </h2>
              {video.description && (
                <p className="text-gray-300 line-clamp-2 max-w-2xl text-sm sm:text-base mb-4 drop-shadow">
                  {video.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-gray-300 font-medium">
                <div className="flex items-center gap-1.5"><Eye className="w-4 h-4 text-primary" /> {video.viewCount} views</div>
                <div className="flex items-center gap-1.5"><Calendar className="w-4 h-4 text-primary" /> {formatDate(video.createdAt)}</div>
                <div className="flex items-center gap-1.5"><HardDrive className="w-4 h-4 text-primary" /> {formatBytes(video.fileSize)}</div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom info (Standard) */}
        {!featured && (
          <div className="mt-3 px-1">
            <h3 className="font-semibold text-foreground line-clamp-1 group-hover:text-primary transition-colors">
              {video.title}
            </h3>
            <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground font-medium">
              <div className="flex items-center gap-1"><Eye className="w-3 h-3" /> {video.viewCount}</div>
              <div className="w-1 h-1 rounded-full bg-muted-foreground/30" />
              <div className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDate(video.createdAt)}</div>
            </div>
          </div>
        )}
      </Link>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this video?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <span className="font-medium text-foreground">"{video.title}"</span> and remove it from the server. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteVideo.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteVideo.isPending}
            >
              {deleteVideo.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
