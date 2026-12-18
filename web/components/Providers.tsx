"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { CssBaseline, Box } from "@mui/material";
import Navbar from "@/components/Navbar";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AuthProvider } from "@/context/AuthContext";
import { AppThemeProvider } from "@/context/ThemeContext";

const PUBLIC_PATHS = ["/login", "/register"];

function AppAuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (isPublic) {
    return <>{children}</>;
  }

  return <ProtectedRoute>{children}</ProtectedRoute>;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppThemeProvider>
      <AuthProvider>
        <CssBaseline />
        <Box
          sx={{
            minHeight: "100vh",
            bgcolor: "background.default",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Navbar />
          <Box component="main" sx={{ flexGrow: 1 }}>
            <AppAuthGate>{children}</AppAuthGate>
          </Box>
        </Box>
      </AuthProvider>
    </AppThemeProvider>
  );
}
