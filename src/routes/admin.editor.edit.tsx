import AdminGuard from "@/components/AdminGuard";
import AdminEditor from "@/pages/admin/AdminEditor";
import { ADMIN_NOINDEX_HEADERS, ADMIN_ROBOTS_META } from "@/lib/admin-seo";

export const meta = () => ADMIN_ROBOTS_META;
export const headers = () => ADMIN_NOINDEX_HEADERS;

export default function AdminEditorEditRoute() {
  return (
    <AdminGuard>
      <AdminEditor />
    </AdminGuard>
  );
}
