"use client";

import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Avatar,
} from "@mui/material";
import PeopleIcon from "@mui/icons-material/People";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import WorkIcon from "@mui/icons-material/Work";

interface StaffKpiHeaderProps {
  totalEmployees: number;
  driversWithLicense: number;
  totalPositions: number;
}

export function StaffKpiHeader({
  totalEmployees,
  driversWithLicense,
  totalPositions,
}: StaffKpiHeaderProps) {
  return (
    <Box sx={{ mb: { xs: 2.5, md: 3.5 }, width: "100%" }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: { xs: 1.5, sm: 2 },
          mb: { xs: 2, md: 3 },
        }}
      >
        <Avatar
          variant="rounded"
          sx={{
            bgcolor: "primary.main",
            width: { xs: 40, sm: 48 },
            height: { xs: 40, sm: 48 },
            borderRadius: 2.5,
            flexShrink: 0,
          }}
        >
          <PeopleIcon fontSize="medium" />
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            component="h1"
            sx={{
              fontWeight: 700,
              fontSize: { xs: "1.45rem", sm: "1.85rem", md: "2.125rem" },
            }}
          >
            Персонал и справочники
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Учёт сотрудников, СНИЛС, совмещаемых должностей, водительских прав и
            справочников
          </Typography>
        </Box>
      </Box>

      <Grid container spacing={{ xs: 1.5, sm: 2, md: 2.5 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                py: { xs: 1.5, sm: 2 },
              }}
            >
              <Avatar
                sx={{
                  bgcolor: "primary.light",
                  color: "primary.contrastText",
                  flexShrink: 0,
                }}
              >
                <PeopleIcon />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" noWrap>
                  Всего сотрудников
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {totalEmployees}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                py: { xs: 1.5, sm: 2 },
              }}
            >
              <Avatar
                sx={{
                  bgcolor: "success.light",
                  color: "success.contrastText",
                  flexShrink: 0,
                }}
              >
                <CardMembershipIcon />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" noWrap>
                  С водительским удостоверением
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {driversWithLicense}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
            <CardContent
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                py: { xs: 1.5, sm: 2 },
              }}
            >
              <Avatar
                sx={{
                  bgcolor: "info.light",
                  color: "info.contrastText",
                  flexShrink: 0,
                }}
              >
                <WorkIcon />
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" noWrap>
                  Должностей в справочнике
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {totalPositions}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
