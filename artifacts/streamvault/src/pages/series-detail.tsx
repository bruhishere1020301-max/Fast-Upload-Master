import { Link, useParams } from "wouter";
import { ArrowLeft, Tv2, PlayCircle, Clock, Eye } from "lucide-react";
import { useGetSeries } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { formatDuration, formatDate } from "@/lib/format";

export default function SeriesDetail() {
  const params = useParams();
  const id = parseInt(params.id || "0", 10);
  const { data: series, isLoading, error } = useGetSeries(id, { query: { enabled: !!id } });

  if (error) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center text-center p-4">
        <h1 className="text-2xl font-bold mb-2">Series not found</h1>
        <Link href="/series" className="text-primary hover:underline flex items-center gap-2 mt-4">
          <ArrowLeft className="w-4 h-4" /> Back to Series
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="container max-w-[1400px] mx-auto px-4 py-8">
        <Link href="/series" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" /> All Series
        </Link>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-5 w-40" />
          </div>
        ) : series ? (
          <>
            <div className="flex flex-col md:flex-row gap-6 mb-10">
              <div className="w-full md:w-48 aspect-[3/4] rounded-xl overflow-hidden bg-gradient-to-br from-primary/20 to-muted shrink-0 flex items-center justify-center">
                {series.coverImageUrl ? (
                  <img src={series.coverImageUrl} alt={series.title} className="w-full h-full object-cover" />
                ) : (
                  <Tv2 className="w-16 h-16 text-primary/30" />
                )}
              </div>
              <div className="flex flex-col justify-end">
                <h1 className="text-3xl md:text-4xl font-bold mb-2">{series.title}</h1>
                {series.genre && (
                  <Badge variant="outline" className="w-fit mb-3 border-primary/30 text-primary">{series.genre}</Badge>
                )}
                {series.description && (
                  <p className="text-muted-foreground max-w-2xl leading-relaxed">{series.description}</p>
                )}
                <p className="text-sm text-muted-foreground mt-3">
                  {series.episodes?.length ?? 0} episode{(series.episodes?.length ?? 0) !== 1 ? "s" : ""}
                </p>
              </div>
            </div>

            <h2 className="text-xl font-bold mb-4">Episodes</h2>
            {!series.episodes || series.episodes.length === 0 ? (
              <div className="text-center py-16 bg-card rounded-xl border border-dashed border-border">
                <PlayCircle className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground">No episodes yet. Upload an episode and assign it to this series.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {series.episodes.map((ep) => (
                  <Link key={ep.id} href={`/watch/${ep.id}`}>
                    <div className="group flex gap-4 items-center bg-card border border-border/50 hover:border-primary/50 rounded-xl p-4 transition-all">
                      <div className="w-32 md:w-44 aspect-video rounded-lg overflow-hidden bg-muted relative shrink-0">
                        {ep.thumbnailUrl ? (
                          <img src={ep.thumbnailUrl} alt={ep.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <PlayCircle className="w-8 h-8 text-primary/30" />
                          </div>
                        )}
                        {ep.duration && (
                          <div className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] px-1.5 rounded">
                            {formatDuration(ep.duration)}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                            {ep.seasonNumber && ep.seasonNumber > 1 ? `S${ep.seasonNumber} ` : ""}E{ep.episodeNumber ?? "?"}
                          </span>
                        </div>
                        <h3 className="font-semibold group-hover:text-primary transition-colors line-clamp-1">{ep.title}</h3>
                        {ep.description && (
                          <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{ep.description}</p>
                        )}
                        <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {ep.viewCount} views</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDate(ep.createdAt)}</span>
                        </div>
                      </div>
                      <div className="hidden md:flex shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="bg-primary text-white rounded-full p-3">
                          <PlayCircle className="w-5 h-5" />
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
