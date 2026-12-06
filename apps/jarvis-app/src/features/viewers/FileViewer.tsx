import { Component, lazy, Suspense, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { Loader } from "../../shared/ui/Loader";
import type { ViewerKind } from "./kind";

// Each viewer brings its own library (pdf.js, SheetJS, mammoth): loaded only when a file needs it.
const PdfView = lazy(() => import("./PdfView"));
const SheetView = lazy(() => import("./SheetView"));
const DocxView = lazy(() => import("./DocxView"));
const ImageView = lazy(() => import("./ImageView"));

const Center = ({ children }: { children: React.ReactNode }) => (
  <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 px-6 text-center">
    {children}
  </div>
);

/** A file a viewer library can't read (damaged, encrypted, an odd variant) shows a message, not a broken screen. */
class ViewerBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    return this.state.error ? (
      <Center>
        <p className="text-sm text-danger-text">
          Couldn't open this file: {this.state.error}
        </p>
      </Center>
    ) : (
      this.props.children
    );
  }
}

/** A project file shown as what it is: PDF pages, a spreadsheet, a document or a picture. */
export function FileViewer({
  workspaceId,
  path,
  kind,
}: {
  workspaceId: string;
  path: string;
  kind: ViewerKind;
}) {
  const bytes = useQuery({
    queryKey: queryKeys.workspaceRaw(workspaceId, path),
    queryFn: ({ signal }) => api.readWorkspaceRaw(workspaceId, path, signal),
    staleTime: 15_000,
    gcTime: 60_000,
  });
  if (bytes.isPending)
    return (
      <Center>
        <Loader />
      </Center>
    );
  if (bytes.isError)
    return (
      <Center>
        <p className="text-sm text-danger-text">{bytes.error.message}</p>
      </Center>
    );
  return <BytesViewer data={bytes.data} path={path} kind={kind} />;
}

/** Bytes already in hand (a project file, a file on the Hub) shown by the viewer for its kind. */
export function BytesViewer({ data, path, kind }: { data: ArrayBuffer; path: string; kind: ViewerKind }) {
  return (
    <ViewerBoundary key={path}>
      <Suspense
        fallback={
          <Center>
            <Loader />
          </Center>
        }
      >
        {kind === "pdf" ? (
          <PdfView data={data} />
        ) : kind === "sheet" || kind === "csv" ? (
          <SheetView data={data} path={path} />
        ) : kind === "docx" ? (
          <DocxView data={data} />
        ) : (
          <ImageView data={data} path={path} />
        )}
      </Suspense>
    </ViewerBoundary>
  );
}
