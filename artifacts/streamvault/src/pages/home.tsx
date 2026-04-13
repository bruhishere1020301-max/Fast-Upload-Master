import { useState } from "wouter";
import { Link } from "wouter";
import { Play, TrendingUp, Sparkles, AlertCircle } from "lucide-react";
import { useListVideos, useGetRecentVideos } from "@workspace/api-client-react";
import { VideoCard } from "@/components/video-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

export default function Home() {
  const { data: recentVideos, isLoading: isLoadingRecent } = useListVideos({ search: "" }, { query: { queryKey: ["listVideos", "recent"] } });
  
  // Actually the spec says useGetRecentVideos, but let's use it properly
  const { data: trendingVideos, isLoading: isLoadingTrending } = useGetRecentVideos();
  
  const heroVideo = trendingVideos?.[0] || recentVideos?.[0];
  const allOtherVideos = recentVideos?.filter(v => v.id !== heroVideo?.id) || [];

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Hero Section */}
      <section className="relative w-full pt-6 px-4 md:px-8 max-w-[1600px] mx-auto">
        {isLoadingRecent || isLoadingTrending ? (
          <Skeleton className="w-full aspect-video rounded-xl bg-muted/20" />
        ) : heroVideo ? (
          <div className="relative group">
            <VideoCard video={heroVideo} featured />
            <div className="absolute top-6 left-6 flex items-center gap-2 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 z-10">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-xs font-semibold text-white uppercase tracking-wider">Featured Premiere</span>
            </div>
          </div>
        ) : (
          <div className="w-full aspect-video rounded-xl bg-card border border-border/50 flex flex-col items-center justify-center text-center p-8">
            <AlertCircle className="w-16 h-16 text-muted-foreground mb-4" />
            <h2 className="text-2xl font-bold mb-2">No videos yet</h2>
            <p className="text-muted-foreground mb-6 max-w-md">Your library is empty. Upload your first video to start building your personal streaming service.</p>
            <Link href="/upload">
              <Button size="lg" className="gap-2 font-bold">
                <Play className="w-5 h-5" />
                Upload First Video
              </Button>
            </Link>
          </div>
        )}
      </section>

      {/* Continue Watching / Recent */}
      {trendingVideos && trendingVideos.length > 1 && (
        <section className="mt-12 px-4 md:px-8 max-w-[1600px] mx-auto">
          <div className="flex items-center gap-3 mb-6">
            <TrendingUp className="w-6 h-6 text-primary" />
            <h2 className="text-2xl font-bold tracking-tight">Recent Additions</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
            {trendingVideos.slice(1, 6).map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        </section>
      )}

      {/* All Videos Grid */}
      {allOtherVideos && allOtherVideos.length > 0 && (
        <section className="mt-16 px-4 md:px-8 max-w-[1600px] mx-auto">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold tracking-tight">Browse Library</h2>
            <Link href="/library">
              <Button variant="ghost" className="text-primary hover:text-primary hover:bg-primary/10">
                View All
              </Button>
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-6 gap-y-10">
            {allOtherVideos.slice(0, 10).map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
