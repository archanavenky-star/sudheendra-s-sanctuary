import { ADMIN_NOINDEX_HEADERS, ADMIN_ROBOTS_META } from "@/lib/admin-seo";
export { default } from "@/pages/admin/AdminLogin";

export const meta = () => ADMIN_ROBOTS_META;
export const headers = () => ADMIN_NOINDEX_HEADERS;
