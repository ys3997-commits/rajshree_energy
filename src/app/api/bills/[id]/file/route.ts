import { AccessDeniedError } from "@/lib/auth/access";
import { getBillFile } from "@/lib/actions/bills";
import { billFileContentDisposition } from "@/lib/domain/bills";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const download = new URL(request.url).searchParams.get("download") === "1";
  try {
    const file = await getBillFile(id);
    return new Response(Buffer.from(file.fileData), {
      headers: {
        "Content-Type": file.fileMime || "application/octet-stream",
        "Content-Disposition": billFileContentDisposition(file.fileName, download),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      return new Response("Not found", { status: 404 });
    }
    return new Response("Not found", { status: 404 });
  }
}
