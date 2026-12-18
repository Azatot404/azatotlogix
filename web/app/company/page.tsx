"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchCompanyDetails,
  saveCompanyDetails,
  fetchDictionaryItems,
  createDictionaryItem,
  updateDictionaryItem,
  deleteDictionaryItem,
  CompanyDetails,
  TextDictionaryItem,
  DictionaryEndpoint,
} from "./companyApi";
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  TextField,
  Button,
  CircularProgress,
  Alert,
  Stack,
  Divider,
  Avatar,
  Snackbar,
  Paper,
  Chip,
  List,
  ListItem,
  ListItemText,
  IconButton,
  Tooltip,
} from "@mui/material";
import DomainIcon from "@mui/icons-material/Domain";
import SaveIcon from "@mui/icons-material/Save";
import BadgeIcon from "@mui/icons-material/Badge";
import ContactPhoneIcon from "@mui/icons-material/ContactPhone";
import DescriptionIcon from "@mui/icons-material/Description";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import ListAltIcon from "@mui/icons-material/ListAlt";

interface DictionaryCardProps {
  title: string;
  placeholder: string;
  endpoint: DictionaryEndpoint;
  items: TextDictionaryItem[];
  onChanged: (endpoint: DictionaryEndpoint) => Promise<void>;
  onToast: (message: string, severity?: "success" | "error") => void;
}

function DictionaryCard({
  title,
  placeholder,
  endpoint,
  items,
  onChanged,
  onToast,
}: DictionaryCardProps) {
  const [newText, setNewText] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newText.trim();
    if (!clean) return;

    try {
      setAdding(true);
      await createDictionaryItem(endpoint, clean);
      setNewText("");
      await onChanged(endpoint);
      onToast("Запись добавлена");
    } catch (err: any) {
      onToast(err.message || "Ошибка добавления", "error");
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (item: TextDictionaryItem) => {
    setEditingId(item.id);
    setEditingText(item.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingText("");
  };

  const handleSaveEdit = async (id: string) => {
    const clean = editingText.trim();
    if (!clean) return;

    try {
      setSavingId(id);
      await updateDictionaryItem(endpoint, id, clean);
      setEditingId(null);
      setEditingText("");
      await onChanged(endpoint);
      onToast("Запись обновлена");
    } catch (err: any) {
      onToast(err.message || "Ошибка обновления", "error");
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (item: TextDictionaryItem) => {
    if (!confirm(`Удалить запись «${item.text}»?`)) return;
    try {
      await deleteDictionaryItem(endpoint, item.id);
      if (editingId === item.id) cancelEdit();
      await onChanged(endpoint);
      onToast("Запись удалена");
    } catch (err: any) {
      onToast(err.message || "Ошибка удаления", "error");
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, height: "100%" }}>
      <CardContent
        sx={{
          p: 2.5,
          display: "flex",
          flexDirection: "column",
          height: "100%",
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          {title}
        </Typography>

        <Box
          component="form"
          onSubmit={handleAdd}
          sx={{ display: "flex", gap: 1, mb: 2 }}
        >
          <TextField
            size="small"
            fullWidth
            placeholder={placeholder}
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
          />
          <Button
            type="submit"
            variant="contained"
            size="small"
            disabled={adding || !newText.trim()}
            startIcon={<AddIcon />}
            sx={{
              textTransform: "none",
              borderRadius: 2,
              px: 1.75,
              flexShrink: 0,
            }}
          >
            Добавить
          </Button>
        </Box>

        {items.length === 0 ? (
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              textAlign: "center",
              borderStyle: "dashed",
              borderRadius: 2,
              bgcolor: "grey.50",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              Записей пока нет
            </Typography>
          </Paper>
        ) : (
          <Paper
            variant="outlined"
            sx={{ borderRadius: 2, overflow: "hidden", flexGrow: 1 }}
          >
            <List dense disablePadding>
              {items.map((item, idx) => {
                const isEditing = editingId === item.id;
                return (
                  <ListItem
                    key={item.id}
                    divider={idx < items.length - 1}
                    secondaryAction={
                      isEditing ? (
                        <Stack direction="row" spacing={0.5}>
                          <Tooltip title="Сохранить">
                            <span>
                              <IconButton
                                size="small"
                                color="success"
                                disabled={
                                  savingId === item.id || !editingText.trim()
                                }
                                onClick={() => handleSaveEdit(item.id)}
                              >
                                <CheckIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="Отмена">
                            <IconButton size="small" onClick={cancelEdit}>
                              <CloseIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      ) : (
                        <Stack direction="row" spacing={0.5}>
                          <Tooltip title="Редактировать">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => startEdit(item)}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Удалить">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDelete(item)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      )
                    }
                    sx={{ pr: 10, py: 0.75 }}
                  >
                    {isEditing ? (
                      <TextField
                        size="small"
                        fullWidth
                        autoFocus
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveEdit(item.id);
                          } else if (e.key === "Escape") {
                            cancelEdit();
                          }
                        }}
                      />
                    ) : (
                      <ListItemText
                        primary={item.text}
                        slotProps={{
                          primary: {
                            variant: "body2",
                            sx: { fontWeight: 500, wordBreak: "break-word" },
                          },
                        }}
                      />
                    )}
                  </ListItem>
                );
              })}
            </List>
          </Paper>
        )}
      </CardContent>
    </Card>
  );
}

export default function CompanyPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSavedRecord, setHasSavedRecord] = useState(false);

  const [form, setForm] = useState<CompanyDetails>({
    companyName: "",
    ownerInfo: "",
    address: "",
    phone: "",
    ogrn: "",
    okud: "",
    okpo: "",
  });

  const [communicationTypes, setCommunicationTypes] = useState<
    TextDictionaryItem[]
  >([]);
  const [transportTypes, setTransportTypes] = useState<TextDictionaryItem[]>(
    [],
  );
  const [ownerOrgMarks, setOwnerOrgMarks] = useState<TextDictionaryItem[]>([]);

  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const showToast = useCallback(
    (message: string, severity: "success" | "error" = "success") => {
      setToast({ open: true, message, severity });
    },
    [],
  );

  const reloadDictionary = useCallback(async (endpoint: DictionaryEndpoint) => {
    const rows = await fetchDictionaryItems(endpoint);
    if (endpoint === "communication-types") setCommunicationTypes(rows);
    if (endpoint === "transport-types") setTransportTypes(rows);
    if (endpoint === "owner-org-marks") setOwnerOrgMarks(rows);
  }, []);

  useEffect(() => {
    const loadAll = async () => {
      try {
        const [data, commRows, transRows, marksRows] = await Promise.all([
          fetchCompanyDetails(),
          fetchDictionaryItems("communication-types").catch(() => []),
          fetchDictionaryItems("transport-types").catch(() => []),
          fetchDictionaryItems("owner-org-marks").catch(() => []),
        ]);

        if (data) {
          setForm({
            companyName: data.companyName || "",
            ownerInfo: data.ownerInfo || "",
            address: data.address || "",
            phone: data.phone || "",
            ogrn: data.ogrn || "",
            okud: data.okud || "",
            okpo: data.okpo || "",
          });
          setHasSavedRecord(true);
        }

        setCommunicationTypes(commRows);
        setTransportTypes(transRows);
        setOwnerOrgMarks(marksRows);
      } catch (err: any) {
        setError(err.message || "Ошибка загрузки данных");
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, []);

  const handleChange =
    (field: keyof CompanyDetails) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) return;

    try {
      setSaving(true);
      const saved = await saveCompanyDetails({
        companyName: form.companyName.trim(),
        ownerInfo: form.ownerInfo?.trim() || undefined,
        address: form.address?.trim() || undefined,
        phone: form.phone?.trim() || undefined,
        ogrn: form.ogrn?.trim() || undefined,
        okud: form.okud?.trim() || undefined,
        okpo: form.okpo?.trim() || undefined,
      });

      setForm({
        companyName: saved.companyName || "",
        ownerInfo: saved.ownerInfo || "",
        address: saved.address || "",
        phone: saved.phone || "",
        ogrn: saved.ogrn || "",
        okud: saved.okud || "",
        okpo: saved.okpo || "",
      });
      setHasSavedRecord(true);
      showToast("Реквизиты компании успешно сохранены");
    } catch (err: any) {
      showToast(err.message || "Ошибка сохранения", "error");
    } finally {
      setSaving(false);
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
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "center" },
          gap: 2,
          mb: 4,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Avatar
            variant="rounded"
            sx={{
              bgcolor: "primary.main",
              width: 48,
              height: 48,
              borderRadius: 2,
            }}
          >
            <DomainIcon fontSize="medium" />
          </Avatar>
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
              Компания-перевозчик
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Реквизиты организации и справочники для путевых листов
            </Typography>
          </Box>
        </Box>

        {hasSavedRecord ? (
          <Chip
            icon={<CheckCircleIcon />}
            label="Реквизиты заполнены"
            color="success"
            variant="outlined"
            sx={{ fontWeight: 600 }}
          />
        ) : (
          <Chip
            label="Требуется заполнение"
            color="warning"
            variant="outlined"
            sx={{ fontWeight: 600 }}
          />
        )}
      </Box>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Card variant="outlined" sx={{ borderRadius: 3 }}>
            <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
              <Box component="form" onSubmit={handleSubmit}>
                <Box
                  sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}
                >
                  <BadgeIcon color="primary" fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    Основные сведения
                  </Typography>
                </Box>

                <Stack spacing={2.5} sx={{ mb: 3.5 }}>
                  <TextField
                    label="Наименование организации / ИП"
                    placeholder="ООО «Азатот Логистикс»"
                    fullWidth
                    required
                    value={form.companyName}
                    onChange={handleChange("companyName")}
                  />
                  <TextField
                    label="Сведения о владельце / руководителе"
                    placeholder="Генеральный директор Иванов И.И."
                    fullWidth
                    value={form.ownerInfo}
                    onChange={handleChange("ownerInfo")}
                    helperText="Отображается в графе владельца транспортного средства"
                  />
                </Stack>

                <Divider sx={{ my: 3 }} />

                <Box
                  sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}
                >
                  <ContactPhoneIcon color="primary" fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    Адрес и контакты
                  </Typography>
                </Box>

                <Stack spacing={2.5} sx={{ mb: 3.5 }}>
                  <TextField
                    label="Юридический / фактический адрес"
                    placeholder="190000, г. Санкт-Петербург, ул. Софийская, д. 14"
                    fullWidth
                    multiline
                    minRows={2}
                    value={form.address}
                    onChange={handleChange("address")}
                  />
                  <TextField
                    label="Контактный телефон диспетчерской"
                    placeholder="+7 (812) 555-35-35"
                    fullWidth
                    value={form.phone}
                    onChange={handleChange("phone")}
                  />
                </Stack>

                <Divider sx={{ my: 3 }} />

                <Box
                  sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}
                >
                  <DescriptionIcon color="primary" fontSize="small" />
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    Регистрационные коды
                  </Typography>
                </Box>

                <Grid container spacing={2} sx={{ mb: 4 }}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="ОГРН / ОГРНИП"
                      placeholder="1187847000000"
                      fullWidth
                      value={form.ogrn}
                      onChange={handleChange("ogrn")}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Форма по ОКУД"
                      placeholder="0345001"
                      fullWidth
                      value={form.okud}
                      onChange={handleChange("okud")}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Код по ОКПО"
                      placeholder="12345678"
                      fullWidth
                      value={form.okpo}
                      onChange={handleChange("okpo")}
                    />
                  </Grid>
                </Grid>

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  startIcon={<SaveIcon />}
                  disabled={saving}
                  sx={{
                    textTransform: "none",
                    borderRadius: 2,
                    px: 3,
                    width: { xs: "100%", sm: "auto" },
                  }}
                >
                  {saving ? "Сохранение..." : "Сохранить реквизиты"}
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Card
            variant="outlined"
            sx={{
              borderRadius: 3,
              bgcolor: "grey.50",
              position: { md: "sticky" },
              top: { md: 88 },
            }}
          >
            <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
              <Typography
                variant="subtitle2"
                color="text.secondary"
                sx={{
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  fontWeight: 700,
                  mb: 2,
                }}
              >
                Предпросмотр в путевом листе
              </Typography>

              <Paper
                variant="outlined"
                sx={{
                  p: 2.5,
                  borderRadius: 2,
                  bgcolor: "background.paper",
                  borderStyle: "dashed",
                  borderColor: "grey.400",
                }}
              >
                <Stack spacing={1.5}>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 1,
                      pb: 1,
                      borderBottom: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Форма по ОКУД: <b>{form.okud || "—"}</b>
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ОКПО: <b>{form.okpo || "—"}</b>
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Организация (перевозчик):
                    </Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {form.companyName || "Не указано"}
                    </Typography>
                  </Box>

                  {form.ownerInfo && (
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Владелец ТС:
                      </Typography>
                      <Typography variant="body2">{form.ownerInfo}</Typography>
                    </Box>
                  )}

                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Адрес и телефон:
                    </Typography>
                    <Typography variant="body2">
                      {[form.address, form.phone].filter(Boolean).join(", ") ||
                        "—"}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      pt: 1,
                      borderTop: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontFamily: "monospace" }}
                    >
                      ОГРН: {form.ogrn || "—"}
                    </Typography>
                  </Box>
                </Stack>
              </Paper>

              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mt: 2 }}
              >
                Эти данные будут автоматически подставляться в шапку каждого
                нового путевого листа при формировании документа.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Box sx={{ mt: 5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2.5 }}>
          <ListAltIcon color="primary" />
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              Справочники путевых листов
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Добавление, редактирование и удаление значений для видов
              сообщения, видов перевозок и отметок организации-владельца
            </Typography>
          </Box>
        </Box>

        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            <DictionaryCard
              title="1. Вид сообщения"
              placeholder="Например: Регулярное, По заказу..."
              endpoint="communication-types"
              items={communicationTypes}
              onChanged={reloadDictionary}
              onToast={showToast}
            />
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <DictionaryCard
              title="2. Вид перевозок"
              placeholder="Например: Грузовые, Коммерческие..."
              endpoint="transport-types"
              items={transportTypes}
              onChanged={reloadDictionary}
              onToast={showToast}
            />
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <DictionaryCard
              title="3. Отметки организации-владельца"
              placeholder="Например: Собственный ТС, В аренде..."
              endpoint="owner-org-marks"
              items={ownerOrgMarks}
              onChanged={reloadDictionary}
              onToast={showToast}
            />
          </Grid>
        </Grid>
      </Box>

      <Snackbar
        open={toast.open}
        autoHideDuration={3500}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
