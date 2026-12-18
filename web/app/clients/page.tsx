"use client";

import { useEffect, useState } from "react";

import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  CircularProgress,
  Alert,
  TextField,
  Button,
  IconButton,
  Divider,
  Stack,
  Collapse,
} from "@mui/material";
import BusinessIcon from "@mui/icons-material/Business";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import {
  ClientAddressPayload,
  fetchClients,
  createClient,
  deleteClient,
  addClientAddress,
  deleteClientAddress,
} from "./api";

interface ClientAddress {
  id: string;
  clientId: string;
  address: string;
  city?: string | null;
  comment?: string | null;
}

interface Client {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  addresses: ClientAddress[];
}

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Форма нового клиента
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [draftAddresses, setDraftAddresses] = useState<ClientAddressPayload[]>([
    { address: "", city: "", comment: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Раскрытые блоки управления адресами у существующих клиентов
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
  const [newAddrText, setNewAddrText] = useState("");
  const [newAddrCity, setNewAddrCity] = useState("");
  const [newAddrComment, setNewAddrComment] = useState("");
  const [addrSubmitting, setAddrSubmitting] = useState(false);

  const loadClients = async () => {
    try {
      const data = await fetchClients();
      setClients(data);
    } catch (err: any) {
      setError(err.message || "Ошибка загрузки клиентов");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const handleAddDraftAddressRow = () => {
    setDraftAddresses((prev) => [
      ...prev,
      { address: "", city: "", comment: "" },
    ]);
  };

  const handleRemoveDraftAddressRow = (index: number) => {
    setDraftAddresses((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDraftAddressChange = (
    index: number,
    field: keyof ClientAddressPayload,
    value: string,
  ) => {
    setDraftAddresses((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    );
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const validAddresses = draftAddresses
      .map((a) => ({
        address: a.address.trim(),
        city: a.city?.trim() || undefined,
        comment: a.comment?.trim() || undefined,
      }))
      .filter((a) => a.address.length > 0);

    try {
      setSubmitting(true);
      await createClient({
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        addresses: validAddresses,
      });

      setName("");
      setPhone("");
      setEmail("");
      setDraftAddresses([{ address: "", city: "", comment: "" }]);
      await loadClients();
    } catch (err: any) {
      alert("Ошибка при добавлении клиента: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClient = async (id: string) => {
    if (!confirm("Удалить клиента и все его адреса?")) return;
    try {
      await deleteClient(id);
      if (expandedClientId === id) setExpandedClientId(null);
      await loadClients();
    } catch (err: any) {
      alert("Ошибка при удалении клиента: " + err.message);
    }
  };

  const toggleExpandClient = (clientId: string) => {
    setExpandedClientId((prev) => (prev === clientId ? null : clientId));
    setNewAddrText("");
    setNewAddrCity("");
    setNewAddrComment("");
  };

  const handleAddAddressToExisting = async (
    e: React.FormEvent,
    clientId: string,
  ) => {
    e.preventDefault();
    if (!newAddrText.trim()) return;

    try {
      setAddrSubmitting(true);
      await addClientAddress(clientId, {
        address: newAddrText.trim(),
        city: newAddrCity.trim() || undefined,
        comment: newAddrComment.trim() || undefined,
      });
      setNewAddrText("");
      setNewAddrCity("");
      setNewAddrComment("");
      await loadClients();
    } catch (err: any) {
      alert("Ошибка при добавлении адреса: " + err.message);
    } finally {
      setAddrSubmitting(false);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!confirm("Удалить этот адрес?")) return;
    try {
      await deleteClientAddress(addressId);
      await loadClients();
    } catch (err: any) {
      alert("Ошибка при удалении адреса: " + err.message);
    }
  };

  if (loading) {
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

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">Ошибка: {error}</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      {/* Заголовок */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 4 }}>
        <BusinessIcon color="primary" sx={{ fontSize: 40 }} />
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: "bold" }}>
            Клиенты и адреса доставки
          </Typography>
          <Typography color="text.secondary">
            Справочник контрагентов и пунктов погрузки / разгрузки.
          </Typography>
        </Box>
      </Box>

      {/* Форма добавления клиента и его адресов */}
      <Card elevation={2} sx={{ mb: 5 }}>
        <CardContent>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 3 }}>
            <AddIcon color="primary" />
            <Typography variant="h5" component="h2">
              Добавить клиента
            </Typography>
          </Box>

          <Box component="form" onSubmit={handleCreateClient}>
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  label="Название клиента / компании"
                  placeholder="ООО «СеверЛогистик»"
                  size="small"
                  fullWidth
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3.5 }}>
                <TextField
                  label="Телефон"
                  placeholder="+7 (999) 123-45-67"
                  size="small"
                  fullWidth
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3.5 }}>
                <TextField
                  label="Email"
                  type="email"
                  placeholder="dispatch@company.ru"
                  size="small"
                  fullWidth
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Grid>
            </Grid>

            <Divider sx={{ mb: 2.5 }} />

            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                mb: 2,
                flexWrap: "wrap",
                gap: 1,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <LocationOnIcon color="action" fontSize="small" />
                <Typography variant="subtitle1" sx={{ fontWeight: "bold" }}>
                  Адреса клиента
                </Typography>
              </Box>
              <Button
                type="button"
                size="small"
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={handleAddDraftAddressRow}
                sx={{ textTransform: "none" }}
              >
                Ещё адрес
              </Button>
            </Box>

            <Stack spacing={2} sx={{ mb: 3 }}>
              {draftAddresses.map((addr, idx) => (
                <Grid
                  container
                  spacing={1.5}
                  key={idx}
                  sx={{ alignItems: "center" }}
                >
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Город"
                      placeholder="Санкт-Петербург"
                      size="small"
                      fullWidth
                      value={addr.city || ""}
                      onChange={(e) =>
                        handleDraftAddressChange(idx, "city", e.target.value)
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      label="Адрес (улица, дом, склад)"
                      placeholder="ул. Софийская, д. 14, корп. 2"
                      size="small"
                      fullWidth
                      value={addr.address}
                      onChange={(e) =>
                        handleDraftAddressChange(idx, "address", e.target.value)
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 10, sm: 3 }}>
                    <TextField
                      label="Примечание"
                      placeholder="Ворота №3, пропуск"
                      size="small"
                      fullWidth
                      value={addr.comment || ""}
                      onChange={(e) =>
                        handleDraftAddressChange(idx, "comment", e.target.value)
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 2, sm: 1 }} sx={{ textAlign: "right" }}>
                    {draftAddresses.length > 1 && (
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleRemoveDraftAddressRow(idx)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Grid>
                </Grid>
              ))}
            </Stack>

            <Button
              type="submit"
              variant="contained"
              startIcon={<AddIcon />}
              disabled={submitting}
              sx={{ textTransform: "none" }}
            >
              Сохранить клиента
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* Список клиентов */}
      <Card elevation={2}>
        <CardContent>
          <Typography variant="h5" component="h2" sx={{ mb: 3 }}>
            Список клиентов ({clients.length})
          </Typography>

          {clients.length === 0 ? (
            <Typography color="text.secondary">
              Пока нет добавленных клиентов.
            </Typography>
          ) : (
            <>
              {/* Мобильные карточки */}
              <Box
                sx={{
                  display: { xs: "flex", md: "none" },
                  flexDirection: "column",
                  gap: 2,
                }}
              >
                {clients.map((client) => {
                  const isExpanded = expandedClientId === client.id;
                  return (
                    <Card
                      key={client.id}
                      variant="outlined"
                      sx={{ p: 2, bgcolor: "background.default" }}
                    >
                      <Stack spacing={1.5}>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                          }}
                        >
                          <Box>
                            <Typography
                              variant="subtitle1"
                              sx={{ fontWeight: "bold" }}
                            >
                              {client.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {[client.phone, client.email]
                                .filter(Boolean)
                                .join(" • ") || "Контакты не указаны"}
                            </Typography>
                          </Box>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteClient(client.id)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>

                        <Box>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block", mb: 0.5 }}
                          >
                            Адреса ({client.addresses?.length || 0}):
                          </Typography>
                          {client.addresses && client.addresses.length > 0 ? (
                            <Stack spacing={0.75}>
                              {client.addresses.map((a) => (
                                <Box
                                  key={a.id}
                                  sx={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    bgcolor: "background.paper",
                                    p: 1,
                                    borderRadius: 1,
                                    border: "1px solid",
                                    borderColor: "divider",
                                  }}
                                >
                                  <Box>
                                    <Typography
                                      variant="body2"
                                      sx={{ fontWeight: 500 }}
                                    >
                                      {a.city ? `${a.city}, ` : ""}
                                      {a.address}
                                    </Typography>
                                    {a.comment && (
                                      <Typography
                                        variant="caption"
                                        color="text.secondary"
                                      >
                                        {a.comment}
                                      </Typography>
                                    )}
                                  </Box>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => handleDeleteAddress(a.id)}
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </Box>
                              ))}
                            </Stack>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              Адреса не добавлены
                            </Typography>
                          )}
                        </Box>

                        <Button
                          size="small"
                          variant="text"
                          onClick={() => toggleExpandClient(client.id)}
                          endIcon={
                            isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />
                          }
                          sx={{
                            textTransform: "none",
                            justifyContent: "flex-start",
                            px: 0,
                          }}
                        >
                          Добавить адрес
                        </Button>

                        <Collapse in={isExpanded}>
                          <Box
                            component="form"
                            onSubmit={(e) =>
                              handleAddAddressToExisting(e, client.id)
                            }
                            sx={{
                              pt: 1,
                              display: "flex",
                              flexDirection: "column",
                              gap: 1,
                            }}
                          >
                            <TextField
                              label="Город"
                              size="small"
                              fullWidth
                              value={newAddrCity}
                              onChange={(e) => setNewAddrCity(e.target.value)}
                            />
                            <TextField
                              label="Адрес"
                              size="small"
                              fullWidth
                              required
                              value={newAddrText}
                              onChange={(e) => setNewAddrText(e.target.value)}
                            />
                            <TextField
                              label="Примечание"
                              size="small"
                              fullWidth
                              value={newAddrComment}
                              onChange={(e) =>
                                setNewAddrComment(e.target.value)
                              }
                            />
                            <Button
                              type="submit"
                              size="small"
                              variant="contained"
                              disabled={addrSubmitting}
                              sx={{ textTransform: "none" }}
                            >
                              Добавить
                            </Button>
                          </Box>
                        </Collapse>
                      </Stack>
                    </Card>
                  );
                })}
              </Box>

              {/* Таблица для ПК */}
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{ display: { xs: "none", md: "block" } }}
              >
                <Table>
                  <TableHead sx={{ bgcolor: "grey.100" }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: "bold" }}>Клиент</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>
                        Контакты
                      </TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>Адреса</TableCell>
                      <TableCell align="right" sx={{ fontWeight: "bold" }}>
                        Действия
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {clients.map((client) => {
                      const isExpanded = expandedClientId === client.id;
                      return (
                        <>
                          <TableRow key={client.id} hover>
                            <TableCell sx={{ fontWeight: 600 }}>
                              {client.name}
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2">
                                {client.phone || "—"}
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                {client.email || ""}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              {client.addresses &&
                              client.addresses.length > 0 ? (
                                <Box
                                  sx={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    gap: 0.75,
                                  }}
                                >
                                  {client.addresses.map((a) => (
                                    <Chip
                                      key={a.id}
                                      size="small"
                                      variant="outlined"
                                      label={`${a.city ? `${a.city}, ` : ""}${a.address}${a.comment ? ` (${a.comment})` : ""}`}
                                      onDelete={() => handleDeleteAddress(a.id)}
                                    />
                                  ))}
                                </Box>
                              ) : (
                                <Typography
                                  variant="body2"
                                  color="text.secondary"
                                >
                                  Нет адресов
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right">
                              <Button
                                size="small"
                                startIcon={<AddIcon />}
                                onClick={() => toggleExpandClient(client.id)}
                                sx={{ textTransform: "none", mr: 1 }}
                              >
                                Адрес
                              </Button>
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleDeleteClient(client.id)}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </TableCell>
                          </TableRow>

                          <TableRow key={`${client.id}-add-addr`}>
                            <TableCell
                              colSpan={4}
                              sx={{
                                py: 0,
                                borderBottom: isExpanded ? undefined : "none",
                              }}
                            >
                              <Collapse
                                in={isExpanded}
                                timeout="auto"
                                unmountOnExit
                              >
                                <Box
                                  component="form"
                                  onSubmit={(e) =>
                                    handleAddAddressToExisting(e, client.id)
                                  }
                                  sx={{
                                    p: 2,
                                    my: 1,
                                    bgcolor: "grey.50",
                                    borderRadius: 1,
                                    display: "flex",
                                    gap: 1.5,
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                  }}
                                >
                                  <TextField
                                    label="Город"
                                    size="small"
                                    value={newAddrCity}
                                    onChange={(e) =>
                                      setNewAddrCity(e.target.value)
                                    }
                                    sx={{ width: 170 }}
                                  />
                                  <TextField
                                    label="Новый адрес"
                                    size="small"
                                    required
                                    value={newAddrText}
                                    onChange={(e) =>
                                      setNewAddrText(e.target.value)
                                    }
                                    sx={{ flexGrow: 1, minWidth: 220 }}
                                  />
                                  <TextField
                                    label="Примечание"
                                    size="small"
                                    value={newAddrComment}
                                    onChange={(e) =>
                                      setNewAddrComment(e.target.value)
                                    }
                                    sx={{ width: 200 }}
                                  />
                                  <Button
                                    type="submit"
                                    variant="contained"
                                    size="small"
                                    disabled={addrSubmitting}
                                    sx={{ textTransform: "none" }}
                                  >
                                    Добавить адрес
                                  </Button>
                                </Box>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        </>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}
