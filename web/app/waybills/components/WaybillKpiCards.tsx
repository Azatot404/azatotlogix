"use client";

import {
  Grid,
  Card,
  CardContent,
  Avatar,
  Box,
  Typography,
} from "@mui/material";
import AssignmentIcon from "@mui/icons-material/Assignment";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";

interface WaybillKpiCardsProps {
  stats: {
    total: number;
    active: number;
    closed: number;
  };
  statusFilter: string;
  onSelectFilter: (filter: string) => void;
}

export function WaybillKpiCards({
  stats,
  statusFilter,
  onSelectFilter,
}: WaybillKpiCardsProps) {
  return (
    <Grid
      container
      spacing={{ xs: 1.5, sm: 2, md: 2.5 }}
      sx={{ mb: { xs: 2.5, md: 3.5 } }}
    >
      <Grid size={{ xs: 12, sm: 4 }}>
        <Card
          variant="outlined"
          onClick={() => onSelectFilter("ALL")}
          sx={{
            height: "100%",
            cursor: "pointer",
            borderRadius: 2.5,
            transition: "border-color 0.15s ease, background-color 0.15s ease",
            borderColor: statusFilter === "ALL" ? "primary.main" : "divider",
            bgcolor: statusFilter === "ALL" ? "primary.50" : "background.paper",
          }}
        >
          <CardContent
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: { xs: 1.5, sm: 2 },
            }}
          >
            <Avatar sx={{ bgcolor: "primary.light", flexShrink: 0 }}>
              <AssignmentIcon />
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary" noWrap>
                Всего путевых листов
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                {stats.total}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, sm: 4 }}>
        <Card
          variant="outlined"
          onClick={() => onSelectFilter("ACTIVE")}
          sx={{
            height: "100%",
            cursor: "pointer",
            borderRadius: 2.5,
            transition: "border-color 0.15s ease, background-color 0.15s ease",
            borderColor: statusFilter === "ACTIVE" ? "warning.main" : "divider",
            bgcolor:
              statusFilter === "ACTIVE" ? "warning.50" : "background.paper",
          }}
        >
          <CardContent
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: { xs: 1.5, sm: 2 },
            }}
          >
            <Avatar sx={{ bgcolor: "warning.light", flexShrink: 0 }}>
              <LocalShippingIcon />
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary" noWrap>
                Активные / В рейсе
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                {stats.active}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, sm: 4 }}>
        <Card
          variant="outlined"
          onClick={() => onSelectFilter("CLOSED")}
          sx={{
            height: "100%",
            cursor: "pointer",
            borderRadius: 2.5,
            transition: "border-color 0.15s ease, background-color 0.15s ease",
            borderColor: statusFilter === "CLOSED" ? "success.main" : "divider",
            bgcolor:
              statusFilter === "CLOSED" ? "success.50" : "background.paper",
          }}
        >
          <CardContent
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: { xs: 1.5, sm: 2 },
            }}
          >
            <Avatar sx={{ bgcolor: "success.light", flexShrink: 0 }}>
              <CheckCircleIcon />
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary" noWrap>
                Закрытые рейсы
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                {stats.closed}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
