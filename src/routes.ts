import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("articles", "routes/articles.tsx"),
  route("notes", "routes/notes.tsx"),
  route("series", "routes/series.tsx"),
  route("archive", "routes/archive.tsx"),
  route("read/:slug", "routes/read.$slug.tsx"),
  route("blog/:slug", "routes/blog.$slug.tsx"),
  route("admin/login", "routes/admin.login.tsx"),
  route("admin", "routes/admin.index.tsx"),
  route("admin/blogs", "routes/admin.blogs.tsx"),
  route("admin/blogs/new", "routes/admin.editor.new.tsx"),
  route("admin/blogs/:id/edit", "routes/admin.editor.edit.tsx"),
  route("admin/blogs/preview", "routes/admin.preview.new.tsx"),
  route("admin/blogs/:id/preview", "routes/admin.preview.edit.tsx"),
  route("admin/songs", "routes/admin.songs.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
