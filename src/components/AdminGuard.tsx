import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import LoadingState from "@/components/LoadingState";
import { useAdminAuth } from "@/hooks/use-admin-auth";

const AdminGuard = ({ children }: { children: React.ReactNode }) => {
  const { session, loading } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !session) {
      navigate("/admin/login", { replace: true, state: { from: location } });
    }
  }, [loading, session, navigate, location]);

  if (loading) return <LoadingState label="Checking administrator access…" />;
  if (!session) return <LoadingState label="Redirecting to sign in…" />;
  return <>{children}</>;
};
export default AdminGuard;
