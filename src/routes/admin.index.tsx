import AdminGuard from "@/components/AdminGuard";
import AdminBlogs from "@/pages/admin/AdminBlogs";
import { ADMIN_NOINDEX_HEADERS, ADMIN_ROBOTS_META } from "@/lib/admin-seo";

export const meta = () => ADMIN_ROBOTS_META;
export const headers = () => ADMIN_NOINDEX_HEADERS;

export default function AdminIndexRoute() {
  return (
    <AdminGuard>
      <AdminBlogs />
    </AdminGuard>
  );
}
