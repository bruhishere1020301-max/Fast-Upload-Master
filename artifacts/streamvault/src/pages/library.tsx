import { useState } from "react";
import { Search, Filter, Database, Film, Eye } from "lucide-react";
import { useListVideos, useGetVideoStats } from "@workspace/api-client-react";
import { VideoCard } from "@/components/video-card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBytes } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

export default function Library() {
  const [search, setSearch] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<string>("");

  const { data: stats, isLoading: statsLoading } = useGetVideoStats();
  
  const { data: videos, isLoading: videosLoading } = useListVideos(
    { search, genre: selectedGenre || undefined },
    { query: { queryKey: ["listVideos", search, selectedGenre] } }
  );

  const genres = stats?.genreCounts ? Object.keys(stats.genreCounts).filter(Boolean) : [];

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Stats Banner */}
      <div className="bg-card border-b border-border/50 shadow-sm">
        <div className="container max-w-[1600px] mx-auto px-4 py-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex items-center gap-4 bg-background/50 rounded-lg p-4 border border-border/50">
              <div className="p-3 bg-primary/10 rounded-full text-primary">
                <Film className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">Total Videos</p>
                <p className="text-2xl font-bold">
                  {statsLoading ? <Skeleton className="w-16 h-8 mt-1" /> : (stats?.totalVideos || 0)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 bg-background/50 rounded-lg p-4 border border-border/50">
              <div className="p-3 bg-primary/10 rounded-full text-primary">
                <Eye className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">Total Views</p>
                <p className="text-2xl font-bold">
                  {statsLoading ? <Skeleton className="w-24 h-8 mt-1" /> : (stats?.totalViews || 0).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 bg-background/50 rounded-lg p-4 border border-border/50">
              <div className="p-3 bg-primary/10 rounded-full text-primary">
                <Database className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">Storage Used</p>
                <p className="text-2xl font-bold">
                  {statsLoading ? <Skeleton className="w-20 h-8 mt-1" /> : formatBytes(stats?.totalSizeBytes || 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container max-w-[1600px] mx-auto px-4 mt-8">
        <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Your Library</h1>
          
          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search videos..." 
                className="pl-9 bg-card border-border"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Filters */}
        {genres.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-8 items-center">
            <Filter className="w-4 h-4 text-muted-foreground mr-2" />
            <Badge 
              variant={selectedGenre === "" ? "default" : "outline"}
              className={`cursor-pointer ${selectedGenre === "" ? "bg-primary hover:bg-primary/90" : "hover:bg-muted"}`}
              onClick={() => setSelectedGenre("")}
            >
              All
            </Badge>
            {genres.map(genre => (
              <Badge 
                key={genre}
                variant={selectedGenre === genre ? "default" : "outline"}
                className={`cursor-pointer ${selectedGenre === genre ? "bg-primary hover:bg-primary/90" : "hover:bg-muted"}`}
                onClick={() => setSelectedGenre(selectedGenre === genre ? "" : genre)}
              >
                {genre} <span className="ml-1.5 opacity-60 text-xs">({stats?.genreCounts[genre]})</span>
              </Badge>
            ))}
          </div>
        )}

        {/* Video Grid */}
        {videosLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-6 gap-y-10">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <Skeleton className="w-full aspect-[16/10] rounded-xl" />
                <Skeleton className="w-3/4 h-5" />
                <Skeleton className="w-1/2 h-4" />
              </div>
            ))}
          </div>
        ) : videos && videos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-6 gap-y-10">
            {videos.map(video => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-card rounded-xl border border-border border-dashed">
            <Film className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-medium mb-2">No videos found</h3>
            <p className="text-muted-foreground">
              {search || selectedGenre ? "Try adjusting your search or filters." : "Upload some videos to see them here."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
