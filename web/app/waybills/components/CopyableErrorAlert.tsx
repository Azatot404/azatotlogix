"use client";

import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Collapse,
  Stack,
  Typography,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CheckIcon from "@mui/icons-material/Check";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import {
  formatDiagnosticText,
  toDiagnosticError,
} from "./waybillErrorUtils";

interface CopyableErrorAlertProps {
  error: unknown;
  fallbackMessage?: string;
  frontendWhere?: string;
  onClose?: () => void;
  sx?: object;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CopyableErrorAlert({
  error,
  fallbackMessage = "Произошла ошибка при выполнении операции",
  frontendWhere,
  onClose,
  sx,
}: CopyableErrorAlertProps) {
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  if (!error) return null;

  const diag = toDiagnosticError(error, fallbackMessage, frontendWhere);
  const diagnosticText = formatDiagnosticText(diag, frontendWhere);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(diagnosticText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <Alert
      severity="error"
      onClose={onClose}
      sx={{
        borderRadius: 2,
        "& .MuiAlert-message": { width: "100%" },
        ...sx,
      }}
    >
      <Stack spacing={1}>
        <Typography
          variant="body2"
          sx={{ fontWeight: 600, fontSize: "0.95rem", lineHeight: 1.45 }}
        >
          {diag.message}
        </Typography>

        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 1,
          }}
        >
          <Button
            type="button"
            size="small"
            variant="outlined"
            color="error"
            startIcon={
              copied ? (
                <CheckIcon fontSize="small" />
              ) : (
                <ContentCopyIcon fontSize="small" />
              )
            }
            onClick={() => void handleCopy()}
            sx={{
              textTransform: "none",
              bgcolor: "background.paper",
              fontWeight: 600,
            }}
          >
            {copied
              ? "Скопировано — можно отправить"
              : "Скопировать ошибку для отправки"}
          </Button>

          <Button
            type="button"
            size="small"
            color="error"
            endIcon={showDetails ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            onClick={() => setShowDetails((prev) => !prev)}
            sx={{ textTransform: "none" }}
          >
            {showDetails
              ? "Скрыть детали для разработчика"
              : "Показать, что смотреть в коде"}
          </Button>
        </Box>

        <Collapse in={showDetails}>
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 1.25,
              borderRadius: 1.5,
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "error.light",
              color: "text.primary",
              fontSize: "0.78rem",
              lineHeight: 1.45,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              fontFamily: "monospace",
              userSelect: "text",
            }}
          >
            {diagnosticText}
          </Box>
        </Collapse>
      </Stack>
    </Alert>
  );
}
