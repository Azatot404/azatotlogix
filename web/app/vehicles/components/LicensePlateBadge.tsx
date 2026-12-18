"use client";

import { Box } from "@mui/material";

export function LicensePlateBadge({ plate }: { plate: string }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        px: 1.25,
        py: 0.4,
        borderRadius: 1,
        border: "1.5px solid",
        borderColor: "grey.400",
        bgcolor: "grey.50",
        fontFamily: "monospace",
        fontWeight: 700,
        fontSize: "0.875rem",
        letterSpacing: "0.04em",
        color: "text.primary",
        whiteSpace: "nowrap",
      }}
    >
      {plate}
    </Box>
  );
}
