"use client";

import React, { useState } from "react";
import {
  Box,
  Button,
  IconButton,
  Popover,
  Tooltip,
  Typography,
} from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutlineOutlined";
import CloseIcon from "@mui/icons-material/Close";

interface HelpHintProps {
  title: string;
  children: React.ReactNode;
  ariaLabel?: string;
  size?: "small" | "medium";
}

export function HelpHint({
  title,
  children,
  ariaLabel,
  size = "small",
}: HelpHintProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setAnchorEl(e.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  return (
    <>
      <Tooltip title="Нажмите для подсказки" arrow>
        <IconButton
          type="button"
          size={size}
          aria-label={ariaLabel || `Подсказка: ${title}`}
          onClick={handleOpen}
          sx={{
            color: open ? "primary.main" : "text.secondary",
            bgcolor: open ? "primary.50" : "transparent",
            "&:hover": {
              color: "primary.main",
              bgcolor: "action.hover",
            },
            p: 0.4,
            flexShrink: 0,
          }}
        >
          <HelpOutlineIcon sx={{ fontSize: size === "small" ? 19 : 22 }} />
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "left",
        }}
        transformOrigin={{
          vertical: "top",
          horizontal: "left",
        }}
        slotProps={{
          paper: {
            sx: {
              maxWidth: 400,
              minWidth: 260,
              p: 2,
              borderRadius: 2.5,
              border: "1px solid",
              borderColor: "divider",
              boxShadow: 6,
            },
          },
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 1,
            mb: 1,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <HelpOutlineIcon color="primary" fontSize="small" />
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 700, fontSize: "0.95rem", lineHeight: 1.3 }}
            >
              {title}
            </Typography>
          </Box>
          <IconButton
            type="button"
            size="small"
            aria-label="Закрыть подсказку"
            onClick={() => setAnchorEl(null)}
            sx={{ mt: -0.5, mr: -0.5 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        <Box
          sx={{
            color: "text.primary",
            fontSize: "0.9rem",
            lineHeight: 1.55,
            "& p": { m: 0, mb: 0.75 },
            "& p:last-child": { mb: 0 },
            "& ul": { m: 0, pl: 2.25, mb: 0.75 },
            "& li": { mb: 0.4 },
          }}
        >
          {children}
        </Box>

        <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1.5 }}>
          <Button
            type="button"
            size="small"
            variant="contained"
            onClick={() => setAnchorEl(null)}
            sx={{ textTransform: "none", borderRadius: 1.5, px: 2 }}
          >
            Понятно
          </Button>
        </Box>
      </Popover>
    </>
  );
}
