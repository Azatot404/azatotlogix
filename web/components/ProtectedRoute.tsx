"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Box, CircularProgress, Alert, Container } from "@mui/material";
import { useAuth } from "@/context/AuthContext";
import { isFrontendDevBypassEnabled } from "@/services/authApi";
import type { UserRole } from "@/types/auth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, isAuthenticated } = useAuth();
  const bypass = isFrontendDevBypassEnabled();

  useEffect(() => {
    if (!bypass && !loading && !isAuthenticated) {
      const query = pathname ? `?redirect=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${query}`);
    }
  }, [bypass, loading, isAuthenticated, pathname, router]);

  if (loading && !bypass) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "60vh",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error">
          Недостаточно прав для просмотра этого раздела. Требуемая роль:{" "}
          {allowedRoles.join(", ")}.
        </Alert>
      </Container>
    );
  }

  return <>{children}</>;
}
