import { useState } from "react";
import { Link } from "wouter";
import { Tv2, Plus, Pencil, Trash2, BookOpen, Film } from "lucide-react";
import { useListSeries, useCreateSeries, useDeleteSeries, getListSeriesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { useToast } from "@/hooks/use-toast";

export default function SeriesPage() {
  const { data: seriesList, isLoading } = useListSeries();
  const createSeries = useCreateSeries();
  const deleteSeries = useDeleteSeries();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string } | null>(null);
  const [formData, setFormData] = useState({ title: "", description: "", genre: "" });

  const handleCreate = async () => {
    if (!formData.title.trim()) return;
    createSeries.mutate(
      { data: { title: formData.title.trim(), description: formData.description || null, genre: formData.genre || null } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
          setCreateOpen(false);
          setFormData({ title: "", description: "", genre: "" });
          toast({ title: "Series created", description: `"${formData.title}" has been added.` });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to create series.", variant: "destructive" });
        },
      },
    );
  };

  const handleDelete = (id: number) => {
    deleteSeries.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
          setDeleteTarget(null);
          toast({ title: "Series deleted", description: "Episodes were kept in your library." });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to delete series.", variant: "destructive" });
          setDeleteTarget(null);
        },
      },
    );
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="container max-w-[1400px] mx-auto px-4 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
              <Tv2 className="w-8 h-8 text-primary" /> Anime Series
            </h1>
            <p className="text-muted-foreground mt-1">Organise your anime into series and seasons</p>
          </div>
          <Button onClick={() => setCreateOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" /> New Series
          </Button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-56 rounded-xl" />
            ))}
          </div>
        ) : !seriesList || seriesList.length === 0 ? (
          <div className="text-center py-24 bg-card rounded-xl border border-dashed border-border">
            <Tv2 className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-xl font-semibold mb-2">No series yet</h3>
            <p className="text-muted-foreground mb-6">Create your first anime series to group episodes together.</p>
            <Button onClick={() => setCreateOpen(true)} className="gap-2">
              <Plus className="w-4 h-4" /> Create Series
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {seriesList.map((s) => (
              <div key={s.id} className="group relative bg-card border border-border/50 rounded-xl overflow-hidden hover:border-primary/50 transition-all duration-300">
                <Link href={`/series/${s.id}`}>
                  <div className="aspect-[3/4] bg-gradient-to-br from-primary/20 to-muted flex items-center justify-center relative overflow-hidden">
                    {s.coverImageUrl ? (
                      <img src={s.coverImageUrl} alt={s.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    ) : (
                      <div className="flex flex-col items-center gap-3 text-primary/40">
                        <BookOpen className="w-16 h-16" />
                        <span className="text-sm font-medium">{s.title}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <div className="p-4">
                    <h3 className="font-bold text-lg line-clamp-1 group-hover:text-primary transition-colors">{s.title}</h3>
                    {s.genre && <Badge variant="outline" className="text-xs mt-1 border-primary/30 text-primary">{s.genre}</Badge>}
                    {s.description && (
                      <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{s.description}</p>
                    )}
                    <div className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
                      <Film className="w-3 h-3" /> View episodes
                    </div>
                  </div>
                </Link>
                <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 bg-black/60 hover:bg-destructive text-white hover:text-white rounded-full"
                    onClick={(e) => { e.preventDefault(); setDeleteTarget({ id: s.id, title: s.title }); }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Create New Series</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Series Title <span className="text-destructive">*</span></Label>
              <Input placeholder="e.g. Attack on Titan" value={formData.title} onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Genre</Label>
              <Input placeholder="e.g. Action, Fantasy, Shonen" value={formData.genre} onChange={(e) => setFormData((p) => ({ ...p, genre: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea placeholder="Brief overview of the series..." rows={3} className="resize-none" value={formData.description} onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={!formData.title.trim() || createSeries.isPending}>
              {createSeries.isPending ? "Creating..." : "Create Series"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete series?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the series <span className="font-medium text-foreground">"{deleteTarget?.title}"</span> but keeps all its episodes in your library. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && handleDelete(deleteTarget.id)}
            >
              Delete Series
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
