"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Box,
  Container,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Chip,
  Divider,
  Tooltip,
} from "@mui/material";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import DashboardIcon from "@mui/icons-material/Dashboard";
import PeopleIcon from "@mui/icons-material/People";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import BusinessIcon from "@mui/icons-material/Business";
import DomainIcon from "@mui/icons-material/Domain";
import MenuIcon from "@mui/icons-material/Menu";
import AssignmentIcon from "@mui/icons-material/Assignment";
import LogoutIcon from "@mui/icons-material/Logout";
import LoginIcon from "@mui/icons-material/Login";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import AssessmentIcon from "@mui/icons-material/Assessment";
import MedicalServicesIcon from "@mui/icons-material/MedicalServices";
import FolderSharedIcon from "@mui/icons-material/FolderShared";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import { useAuth } from "@/context/AuthContext";
import { useThemeMode } from "@/context/ThemeContext";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  description?: string;
}

const primaryNavItems: NavItem[] = [
  { label: "Главная", href: "/", icon: <DashboardIcon fontSize="small" /> },
  {
    label: "Путевые листы",
    href: "/waybills",
    icon: <AssignmentIcon fontSize="small" />,
  },
];

const reportNavItems: NavItem[] = [
  {
    label: "Реестр ГСМ (за месяц)",
    href: "/monthly-register",
    icon: <AssessmentIcon fontSize="small" />,
    description: "Пробег и расход топлива по бакам",
  },
  {
    label: "Реестр медосмотров",
    href: "/medical-register",
    icon: <MedicalServicesIcon fontSize="small" />,
    description: "Предрейсовые и послерейсовые осмотры",
  },
];

const dictionaryNavItems: NavItem[] = [
  {
    label: "Машины и прицепы",
    href: "/vehicles",
    icon: <DirectionsCarIcon fontSize="small" />,
  },
  {
    label: "Персонал",
    href: "/staff",
    icon: <PeopleIcon fontSize="small" />,
  },
  {
    label: "Клиенты и адреса",
    href: "/clients",
    icon: <BusinessIcon fontSize="small" />,
  },
  {
    label: "Компания",
    href: "/company",
    icon: <DomainIcon fontSize="small" />,
  },
];

const adminNavItem: NavItem = {
  label: "Пользователи",
  href: "/admin/users",
  icon: <AdminPanelSettingsIcon fontSize="small" />,
};

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, loading, logout } = useAuth();
  const { isDark, toggleTheme } = useThemeMode();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reportsAnchor, setReportsAnchor] = useState<HTMLElement | null>(null);
  const [dictAnchor, setDictAnchor] = useState<HTMLElement | null>(null);

  const handleDrawerToggle = () => {
    setMobileOpen((prev) => !prev);
  };

  const handleLogout = async () => {
    await logout();
    router.push("/login");
    router.refresh();
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const isReportsActive = reportNavItems.some((item) => isActive(item.href));
  const isDictActive = dictionaryNavItems.some((item) => isActive(item.href));

  return (
    <>
      <AppBar
        position="sticky"
        color="default"
        elevation={1}
        sx={{
          bgcolor: "background.paper",
          width: "100%",
          "@media print": { display: "none" },
        }}
      >
        <Container
          maxWidth={false}
          sx={{
            px: { xs: 1.5, sm: 2.5, md: 3, xl: 4 },
            width: "100%",
          }}
        >
          <Toolbar
            disableGutters
            sx={{
              justifyContent: "space-between",
              gap: { xs: 1, md: 1.5, xl: 2 },
              minHeight: { xs: 56, md: 62 },
            }}
          >
            {/* Логотип */}
            <Box
              component={Link}
              href="/"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.25,
                textDecoration: "none",
                color: "inherit",
                flexShrink: 0,
              }}
            >
              <LocalShippingIcon
                color="primary"
                sx={{ fontSize: { xs: 28, md: 30 } }}
              />
              <Typography
                variant="h6"
                color="text.primary"
                sx={{
                  fontWeight: "bold",
                  fontSize: { xs: "1.05rem", md: "1.15rem" },
                  whiteSpace: "nowrap",
                }}
              >
                AzatotLogix
              </Typography>
            </Box>

            {/* Десктопное меню + блок авторизации */}
            <Box
              sx={{
                display: { xs: "none", md: "flex" },
                alignItems: "center",
                justifyContent: "space-between",
                flex: 1,
                minWidth: 0,
                gap: 1.5,
              }}
            >
              <Box
                component="nav"
                aria-label="Основная навигация"
                sx={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "nowrap",
                  gap: 0.75,
                  minWidth: 0,
                }}
              >
                {primaryNavItems.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Button
                      key={item.href}
                      component={Link}
                      href={item.href}
                      startIcon={item.icon}
                      variant={active ? "contained" : "text"}
                      color={active ? "primary" : "inherit"}
                      disableElevation
                      size="small"
                      sx={{
                        textTransform: "none",
                        fontWeight: active ? 600 : 500,
                        borderRadius: 2,
                        px: 1.4,
                        py: 0.75,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.label}
                    </Button>
                  );
                })}

                {/* Отчёты и реестры */}
                <Button
                  startIcon={<AssessmentIcon fontSize="small" />}
                  endIcon={<KeyboardArrowDownIcon fontSize="small" />}
                  variant={isReportsActive ? "contained" : "text"}
                  color={isReportsActive ? "primary" : "inherit"}
                  disableElevation
                  size="small"
                  onClick={(e) => setReportsAnchor(e.currentTarget)}
                  sx={{
                    textTransform: "none",
                    fontWeight: isReportsActive ? 600 : 500,
                    borderRadius: 2,
                    px: 1.4,
                    py: 0.75,
                    whiteSpace: "nowrap",
                  }}
                >
                  Отчёты
                </Button>
                <Menu
                  anchorEl={reportsAnchor}
                  open={Boolean(reportsAnchor)}
                  onClose={() => setReportsAnchor(null)}
                >
                  {reportNavItems.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <MenuItem
                        key={item.href}
                        component={Link}
                        href={item.href}
                        selected={active}
                        onClick={() => setReportsAnchor(null)}
                        sx={{ py: 1 }}
                      >
                        <ListItemIcon
                          sx={{ color: active ? "primary.main" : "inherit" }}
                        >
                          {item.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={item.label}
                          secondary={item.description}
                          slotProps={{
                            primary: {
                              sx: { fontWeight: active ? 600 : 500 },
                            },
                          }}
                        />
                      </MenuItem>
                    );
                  })}
                </Menu>

                {/* Справочники */}
                <Button
                  startIcon={<FolderSharedIcon fontSize="small" />}
                  endIcon={<KeyboardArrowDownIcon fontSize="small" />}
                  variant={isDictActive ? "contained" : "text"}
                  color={isDictActive ? "primary" : "inherit"}
                  disableElevation
                  size="small"
                  onClick={(e) => setDictAnchor(e.currentTarget)}
                  sx={{
                    textTransform: "none",
                    fontWeight: isDictActive ? 600 : 500,
                    borderRadius: 2,
                    px: 1.4,
                    py: 0.75,
                    whiteSpace: "nowrap",
                  }}
                >
                  Справочники
                </Button>
                <Menu
                  anchorEl={dictAnchor}
                  open={Boolean(dictAnchor)}
                  onClose={() => setDictAnchor(null)}
                >
                  {dictionaryNavItems.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <MenuItem
                        key={item.href}
                        component={Link}
                        href={item.href}
                        selected={active}
                        onClick={() => setDictAnchor(null)}
                      >
                        <ListItemIcon
                          sx={{ color: active ? "primary.main" : "inherit" }}
                        >
                          {item.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={item.label}
                          slotProps={{
                            primary: {
                              sx: { fontWeight: active ? 600 : 500 },
                            },
                          }}
                        />
                      </MenuItem>
                    );
                  })}
                </Menu>

                {isAdmin && (
                  <Button
                    component={Link}
                    href={adminNavItem.href}
                    startIcon={adminNavItem.icon}
                    variant={isActive(adminNavItem.href) ? "contained" : "text"}
                    color={isActive(adminNavItem.href) ? "secondary" : "inherit"}
                    disableElevation
                    size="small"
                    sx={{
                      textTransform: "none",
                      fontWeight: isActive(adminNavItem.href) ? 600 : 500,
                      borderRadius: 2,
                      px: 1.4,
                      py: 0.75,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {adminNavItem.label}
                  </Button>
                )}
              </Box>

              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  flexShrink: 0,
                }}
              >
                <Tooltip
                  title={
                    isDark
                      ? "Включить светлую тему"
                      : "Включить тёмную тему"
                  }
                >
                  <IconButton
                    color="inherit"
                    size="small"
                    onClick={toggleTheme}
                    aria-label={
                      isDark
                        ? "Включить светлую тему"
                        : "Включить тёмную тему"
                    }
                    sx={{
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 2,
                      p: 0.75,
                    }}
                  >
                    {isDark ? (
                      <LightModeIcon fontSize="small" color="warning" />
                    ) : (
                      <DarkModeIcon fontSize="small" />
                    )}
                  </IconButton>
                </Tooltip>

                {!loading &&
                  (isAuthenticated && user ? (
                    <>
                      <Chip
                        label={`${user.name} · ${user.role}`}
                        size="small"
                        color={user.role === "admin" ? "secondary" : "default"}
                        sx={{
                          maxWidth: { md: 160, lg: 220 },
                          "& .MuiChip-label": {
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          },
                        }}
                      />
                      <Button
                        color="inherit"
                        size="small"
                        startIcon={<LogoutIcon fontSize="small" />}
                        onClick={handleLogout}
                        sx={{ textTransform: "none", whiteSpace: "nowrap" }}
                      >
                        Выйти
                      </Button>
                    </>
                  ) : (
                    <Button
                      component={Link}
                      href="/login"
                      variant="outlined"
                      size="small"
                      startIcon={<LoginIcon fontSize="small" />}
                      sx={{ textTransform: "none", whiteSpace: "nowrap" }}
                    >
                      Войти
                    </Button>
                  ))}
              </Box>
            </Box>

            {/* Кнопка бургер-меню для мобильных экранов */}
            <IconButton
              color="inherit"
              edge="end"
              onClick={handleDrawerToggle}
              sx={{ display: { md: "none" } }}
              aria-label="Открыть меню"
            >
              <MenuIcon />
            </IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Выезжающее меню для мобильных устройств */}
      <Drawer
        anchor="right"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        sx={{ display: { md: "none" }, "@media print": { display: "none" } }}
      >
        <Box
          sx={{ width: 280, pt: 1.5, pb: 2 }}
          role="presentation"
          onClick={handleDrawerToggle}
        >
          {[
            { title: "Основное", items: primaryNavItems },
            { title: "Отчёты", items: reportNavItems },
            { title: "Справочники", items: dictionaryNavItems },
            ...(isAdmin
              ? [{ title: "Администрирование", items: [adminNavItem] }]
              : []),
          ].map((group, gIdx) => (
            <React.Fragment key={group.title}>
              {gIdx > 0 && <Divider sx={{ my: 0.75 }} />}
              <List
                dense
                subheader={
                  <ListSubheader component="div" sx={{ lineHeight: "32px" }}>
                    {group.title}
                  </ListSubheader>
                }
              >
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <ListItem key={item.href} disablePadding>
                      <ListItemButton
                        component={Link}
                        href={item.href}
                        selected={active}
                      >
                        <ListItemIcon
                          sx={{
                            color: active ? "primary.main" : "inherit",
                            minWidth: 38,
                          }}
                        >
                          {item.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={item.label}
                          slotProps={{
                            primary: {
                              sx: { fontWeight: active ? 600 : 400 },
                            },
                          }}
                        />
                      </ListItemButton>
                    </ListItem>
                  );
                })}
              </List>
            </React.Fragment>
          ))}

          <Divider sx={{ my: 1 }} />

          <List dense>
            <ListItem disablePadding>
              <ListItemButton onClick={toggleTheme}>
                <ListItemIcon sx={{ minWidth: 38 }}>
                  {isDark ? (
                    <LightModeIcon fontSize="small" color="warning" />
                  ) : (
                    <DarkModeIcon fontSize="small" />
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={isDark ? "Светлая тема" : "Тёмная тема"}
                />
              </ListItemButton>
            </ListItem>
          </List>

          <Divider sx={{ my: 1 }} />

          {!loading && (
            <Box sx={{ px: 2, py: 1 }}>
              {isAuthenticated && user ? (
                <>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {user.name}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: "block", mb: 1.5 }}
                  >
                    {user.email} ({user.role})
                  </Typography>
                  <Button
                    fullWidth
                    variant="outlined"
                    size="small"
                    startIcon={<LogoutIcon fontSize="small" />}
                    onClick={handleLogout}
                    sx={{ textTransform: "none" }}
                  >
                    Выйти
                  </Button>
                </>
              ) : (
                <Button
                  fullWidth
                  component={Link}
                  href="/login"
                  variant="contained"
                  size="small"
                  startIcon={<LoginIcon fontSize="small" />}
                  sx={{ textTransform: "none" }}
                >
                  Войти
                </Button>
              )}
            </Box>
          )}
        </Box>
      </Drawer>
    </>
  );
}
