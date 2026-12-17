"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import type { BillFileRow } from "@/lib/actions/bills";

function fileHref(id: string, download = false): string {
  return `/api/bills/${id}/file${download ? "?download=1" : ""}`;
}

function isPdf(file: BillFileRow): boolean {
  return (
    file.fileMime === "application/pdf" ||
    file.fileName.toLowerCase().endsWith(".pdf")
  );
}

function isImage(file: BillFileRow): boolean {
  return file.fileMime.startsWith("image/");
}

function canPreview(file: BillFileRow): boolean {
  return isPdf(file) || isImage(file);
}

function fileTypeLabel(file: BillFileRow): string {
  if (isPdf(file)) return "PDF";
  const fromMime: Record<string, string> = {
    "image/jpeg": "JPG",
    "image/png": "PNG",
    "image/webp": "WEBP",
    "image/gif": "GIF",
  };
  if (fromMime[file.fileMime]) return fromMime[file.fileMime];
  const ext = file.fileName.split(".").pop()?.toUpperCase();
  if (!ext || ext === file.fileName.toUpperCase()) return "FILE";
  if (ext === "JPEG") return "JPG";
  return ext;
}

function PdfIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4.2 1.5h5.1L13 5.3v8.2c0 .8-.6 1.5-1.4 1.5H4.2c-.8 0-1.4-.7-1.4-1.5V3c0-.8.6-1.5 1.4-1.5Zm4.6.6v3.4h3.3L8.8 2.1ZM5 8.2h1.1v4.1H5V8.2Zm2.2 0h1.7c.9 0 1.5.5 1.5 1.3 0 .8-.6 1.3-1.5 1.3H8.3v1.5H7.2V8.2Zm1.1 1v.7h.5c.3 0 .6-.1.6-.4 0-.2-.3-.3-.6-.3h-.5Z"
      />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3.2 2.5h9.6c.7 0 1.2.6 1.2 1.2v8.6c0 .7-.5 1.2-1.2 1.2H3.2c-.7 0-1.2-.5-1.2-1.2V3.7c0-.6.5-1.2 1.2-1.2Zm8.4 8.4-.1-.1-2-2.2-1.7 1.8-2.3-2.8-3 3.3h9.1ZM5.4 6.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z"
      />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4.2 1.5h4.8L12.8 5v8.5c0 .8-.6 1.5-1.4 1.5H4.2c-.8 0-1.4-.7-1.4-1.5V3c0-.8.6-1.5 1.4-1.5Zm4.3.7v3.1h3.2L8.5 2.2ZM4.6 8h6.8v1.1H4.6V8Zm0 2.2h6.8v1.1H4.6v-1.1Zm0 2.2h4.4V13.5H4.6v-1.1Z"
      />
    </svg>
  );
}

function FileKindIcon({ file }: { file: BillFileRow }) {
  if (isPdf(file)) return <PdfIcon />;
  if (isImage(file)) return <ImageIcon />;
  return <FileIcon />;
}

function DownloadLink({ file }: { file: BillFileRow }) {
  return (
    <a
      href={fileHref(file.id, true)}
      className="bill-file-download"
      aria-label={`Download ${file.fileName}`}
    >
      Download
    </a>
  );
}

function FilePreview({ file }: { file: BillFileRow }) {
  const href = fileHref(file.id);
  if (isImage(file)) {
    return (
      <img
        src={href}
        alt={file.fileName}
        className="bill-file-preview-image"
      />
    );
  }
  if (isPdf(file)) {
    return (
      <iframe
        title={file.fileName}
        src={href}
        className="bill-file-preview-frame"
      />
    );
  }
  return (
    <p className="bill-file-preview-fallback">
      This file opens by download.
    </p>
  );
}

export function BillFilesCell({ files }: { files: BillFileRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openFile = files.find((file) => file.id === openId) ?? null;

  if (files.length === 0) return "—";

  return (
    <>
      <div className="bill-files-list">
        {files.map((file) => {
          const label = fileTypeLabel(file);
          const preview = canPreview(file);
          const chip = (
            <>
              <span className="bill-files-chip-icons">
                <FileKindIcon file={file} />
              </span>
              {label}
            </>
          );
          return preview ? (
            <button
              key={file.id}
              type="button"
              className="bill-files-chip"
              aria-haspopup="dialog"
              aria-label={`View ${label}`}
              onClick={() => setOpenId(file.id)}
            >
              {chip}
            </button>
          ) : (
            <span key={file.id} className="bill-files-chip bill-files-chip-static">
              {chip}
            </span>
          );
        })}
      </div>
      <Modal
        open={Boolean(openFile)}
        title="Document"
        className="modal-panel-preview"
        onClose={() => setOpenId(null)}
      >
        {openFile ? (
          <div className="bill-file-preview">
            <div className="bill-file-preview-toolbar">
              <span className="bill-file-preview-name" title={openFile.fileName}>
                {openFile.fileName}
              </span>
              <DownloadLink file={openFile} />
            </div>
            <div className="bill-file-preview-stage">
              <FilePreview file={openFile} />
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
