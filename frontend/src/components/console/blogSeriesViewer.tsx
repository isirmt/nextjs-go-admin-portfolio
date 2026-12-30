"use client";

import {
  DragDropProvider,
  PointerSensor,
  type DragEndEvent,
} from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import {
  EllipsisIcon,
  GripVerticalIcon,
  ListOrderedIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { useBlogSeriesContext } from "@/contexts/blogSeriesContext";
import useConsoleMutation from "@/hooks/useConsoleMutation";
import useUnsavedChanges from "@/hooks/useUnsavedChanges";
import backendApi from "@/lib/auth/backendFetch";
import { formatJapaneseDateTime } from "@/lib/date";
import type { BlogArticleSummary, BlogSeries } from "@/types/blogs/common";
import BlogSeriesEditor from "./blogSeriesEditor";
import ConsoleConfirmDialog from "./consoleConfirmDialog";
import ConsoleFormFeedback from "./consoleFormFeedback";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/ui/dialog";
import { Button } from "@/components/shadcn/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/shadcn/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/shadcn/ui/table";

function SortableSeriesArticle({
  article,
  index,
}: {
  article: BlogArticleSummary;
  index: number;
}) {
  const { ref, handleRef } = useSortable({
    id: article.id,
    index,
  });

  return (
    <TableRow ref={ref} className="bg-background hover:bg-background">
      <TableCell className="w-14">
        <span
          ref={handleRef}
          className="cursor-grab touch-none text-lg leading-none active:cursor-grabbing"
        >
          <GripVerticalIcon />
        </span>
      </TableCell>
      <TableCell className="min-w-0">
        <p className="truncate font-medium">
          {index + 1}. {article.title}
        </p>
      </TableCell>
      <TableCell className="text-muted-foreground hidden text-xs sm:table-cell">
        /{article.slug}
      </TableCell>
    </TableRow>
  );
}

function SeriesArticleOrder({
  series,
  onSaved,
  onDirtyChange,
}: {
  series: BlogSeries;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { refreshBlogSeries } = useBlogSeriesContext();
  const [articles, setArticles] = useState(series.articles);
  const { isDirty } = useUnsavedChanges(articles.map((article) => article.id));
  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);
  const { isPending, error, run } = useConsoleMutation();

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    if (event.canceled) return;
    const { source } = event.operation;
    if (!isSortable(source) || source.initialIndex === source.index) return;

    setArticles((current) => {
      const next = [...current];
      const [moved] = next.splice(source.initialIndex, 1);
      next.splice(source.index, 0, moved);
      return next;
    });
  }, []);

  const handleSaveOrder = async () => {
    const result = await run(async () => {
      const response = await backendApi(`/blog-series/${series.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: series.title,
          slug: series.slug,
          description: series.description,
          article_ids: articles.map((article) => article.id),
        }),
      });
      if (!response.ok) {
        throw new Error(
          (await response.text()) || "並び順の保存に失敗しました",
        );
      }
      await refreshBlogSeries();
    }, "並び順の保存に失敗しました");

    if (result.ok) onSaved();
  };

  return (
    <div className="px-4 py-4">
      <p className="mb-3 text-sm font-medium">記事の並び替え</p>
      {articles.length ? (
        <DragDropProvider sensors={[PointerSensor]} onDragEnd={handleDragEnd}>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-14">順番</TableHead>
                <TableHead>タイトル</TableHead>
                <TableHead className="hidden sm:table-cell">SLUG</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {articles.map((article, index) => (
                <SortableSeriesArticle
                  key={article.id}
                  article={article}
                  index={index}
                />
              ))}
            </TableBody>
          </Table>
        </DragDropProvider>
      ) : (
        <p className="text-muted-foreground text-sm">
          選択されている記事はありません
        </p>
      )}
      <ConsoleFormFeedback className="mt-3" error={error} />
      <Button
        type="button"
        className="mt-3"
        disabled={isPending}
        onClick={handleSaveOrder}
      >
        {isPending ? "保存中" : "並び順を保存"}
      </Button>
    </div>
  );
}

export default function BlogSeriesViewer() {
  const { series, isLoading, error, refreshBlogSeries } =
    useBlogSeriesContext();
  const [editingSeries, setEditingSeries] = useState<BlogSeries | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isEditorDirty, setIsEditorDirty] = useState(false);
  const [expandedSeriesID, setExpandedSeriesID] = useState<string | null>(null);
  const [isOrderDirty, setIsOrderDirty] = useState(false);
  const [deletingSeries, setDeletingSeries] = useState<BlogSeries | null>(null);
  const {
    isPending: isDeleting,
    error: deleteError,
    run: runDelete,
  } = useConsoleMutation();

  const openCreate = () => {
    setEditingSeries(null);
    setIsEditorOpen(true);
  };

  const openEdit = (item: BlogSeries) => {
    setEditingSeries(item);
    setIsEditorOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingSeries) return;
    const result = await runDelete(async () => {
      const response = await backendApi(`/blog-series/${deletingSeries.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(
          (await response.text()) || "シリーズの削除に失敗しました",
        );
      }
      await refreshBlogSeries();
    }, "シリーズの削除に失敗しました");
    if (result.ok) setDeletingSeries(null);
  };

  return (
    <main className="relative w-full space-y-8 px-2.5 py-8 lg:px-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-[#7e11d1]">シリーズ一覧</h2>
        <Button type="button" onClick={openCreate}>
          新規シリーズを作成
        </Button>
      </div>
      <ConsoleFormFeedback error={error} />
      <ConsoleFormFeedback error={deleteError} />
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>シリーズ名</TableHead>
            <TableHead className="w-20">記事数</TableHead>
            <TableHead className="hidden w-36 md:table-cell">
              更新日時
            </TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell
                colSpan={4}
                className="text-muted-foreground h-28 text-center"
              >
                読み込み中です
              </TableCell>
            </TableRow>
          ) : null}
          {!isLoading && series.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={4}
                className="text-muted-foreground h-28 text-center"
              >
                シリーズはありません
              </TableCell>
            </TableRow>
          ) : null}
          {series.map((item) => {
            const isExpanded = expandedSeriesID === item.id;

            return (
              <Fragment key={item.id}>
                <TableRow>
                  <TableCell className="min-w-0">
                    <p className="truncate font-medium">{item.title}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      /{item.slug}
                    </p>
                  </TableCell>
                  <TableCell>{item.articles.length}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {formatJapaneseDateTime(item.updated_at)}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="ghost" size="icon-sm">
                          <EllipsisIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            if (
                              isOrderDirty &&
                              !window.confirm(
                                "保存されていない変更があります。閉じますか？",
                              )
                            )
                              return;
                            setIsOrderDirty(false);
                            setExpandedSeriesID(isExpanded ? null : item.id);
                          }}
                        >
                          <ListOrderedIcon />
                          {isExpanded ? "並び替えを閉じる" : "記事を並び替え"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => openEdit(item)}>
                          <PencilIcon />
                          編集
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setDeletingSeries(item)}
                        >
                          <Trash2Icon />
                          削除
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
                {isExpanded ? (
                  <TableRow className="bg-background hover:bg-background">
                    <TableCell colSpan={4} className="p-0">
                      <SeriesArticleOrder
                        series={item}
                        onDirtyChange={setIsOrderDirty}
                        onSaved={() => {
                          setIsOrderDirty(false);
                          setExpandedSeriesID(null);
                        }}
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
      <Dialog
        open={isEditorOpen}
        onOpenChange={(open) => {
          if (
            !open &&
            isEditorDirty &&
            !window.confirm("保存されていない変更があります。閉じますか？")
          )
            return;
          setIsEditorOpen(open);
          if (!open) setIsEditorDirty(false);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl shadow-none sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {editingSeries ? "シリーズを編集" : "新規シリーズを作成"}
            </DialogTitle>
          </DialogHeader>
          <BlogSeriesEditor
            key={editingSeries?.id ?? "new"}
            series={editingSeries}
            onDirtyChange={setIsEditorDirty}
            onSaved={() => {
              setIsEditorDirty(false);
              setIsEditorOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <ConsoleConfirmDialog
        open={deletingSeries !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingSeries(null);
        }}
        title="シリーズを削除"
        description="シリーズを削除しますか？"
        confirmLabel="削除する"
        confirmingLabel="削除中"
        isConfirming={isDeleting}
        onConfirm={handleDelete}
      />
    </main>
  );
}
