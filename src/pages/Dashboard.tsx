import { useState, useEffect } from 'react';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import type { Kategorien, Ausgaben, Budgets } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  TrendingUp,
  TrendingDown,
  AlertCircle,
  PlusCircle,
  Wallet,
  Calendar,
  PieChart as PieChartIcon,
  Target,
  Loader2
} from 'lucide-react';
import { format, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

// Farbschema für Kategorien (passend zu Living Apps lookup data)
const FARBEN_MAP: Record<string, string> = {
  rot: '#ef4444',
  blau: '#3b82f6',
  gruen: '#10b981',
  gelb: '#f59e0b',
  orange: '#f97316',
  lila: '#a855f7',
  rosa: '#ec4899',
  grau: '#6b7280',
};

const ZAHLUNGSMETHODE_LABELS: Record<string, string> = {
  bargeld: 'Bargeld',
  kreditkarte: 'Kreditkarte',
  debitkarte: 'Debitkarte',
  paypal: 'PayPal',
  ueberweisung: 'Überweisung',
  sonstige: 'Sonstige',
};

export default function Dashboard() {
  const [kategorien, setKategorien] = useState<Kategorien[]>([]);
  const [ausgaben, setAusgaben] = useState<Ausgaben[]>([]);
  const [budgets, setBudgets] = useState<Budgets[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state für neue Ausgabe
  const [formData, setFormData] = useState({
    datum: format(new Date(), 'yyyy-MM-dd'),
    betrag: '',
    kategorie: '',
    beschreibung: '',
    zahlungsort: '',
    zahlungsmethode: 'bargeld',
    notizen: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const [kategorienData, ausgabenData, budgetsData] = await Promise.all([
        LivingAppsService.getKategorien(),
        LivingAppsService.getAusgaben(),
        LivingAppsService.getBudgets(),
      ]);
      setKategorien(kategorienData);
      setAusgaben(ausgabenData);
      setBudgets(budgetsData);
    } catch (err) {
      console.error('Fehler beim Laden der Daten:', err);
      setError('Fehler beim Laden der Daten. Bitte später erneut versuchen.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateAusgabe(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Konvertiere Datum zu ISO mit Uhrzeit (date/datetimeminute Format)
      const dateForAPI = formData.datum + 'T12:00';

      await LivingAppsService.createAusgabenEntry({
        datum: dateForAPI,
        betrag: parseFloat(formData.betrag),
        kategorie: createRecordUrl(APP_IDS.KATEGORIEN, formData.kategorie),
        beschreibung: formData.beschreibung,
        zahlungsort: formData.zahlungsort,
        zahlungsmethode: formData.zahlungsmethode as any,
        notizen: formData.notizen,
      });

      // Erfolg: Dialog schließen, Formular zurücksetzen, Daten neu laden
      setDialogOpen(false);
      setFormData({
        datum: format(new Date(), 'yyyy-MM-dd'),
        betrag: '',
        kategorie: '',
        beschreibung: '',
        zahlungsort: '',
        zahlungsmethode: 'bargeld',
        notizen: '',
      });
      await loadData();
    } catch (err) {
      console.error('Fehler beim Erstellen der Ausgabe:', err);
      alert('Fehler beim Erstellen der Ausgabe. Bitte erneut versuchen.');
    } finally {
      setSubmitting(false);
    }
  }

  // Hilfsfunktion: Finde Kategorie-Name
  function getKategorieName(kategorieUrl: string | null | undefined): string {
    if (!kategorieUrl) return 'Unbekannt';
    const kategorieId = extractRecordId(kategorieUrl);
    if (!kategorieId) return 'Unbekannt';
    const kategorie = kategorien.find(k => k.record_id === kategorieId);
    return kategorie?.fields.kategoriename || 'Unbekannt';
  }

  // Hilfsfunktion: Finde Kategorie-Farbe
  function getKategorieFarbe(kategorieUrl: string | null | undefined): string {
    if (!kategorieUrl) return FARBEN_MAP.grau;
    const kategorieId = extractRecordId(kategorieUrl);
    if (!kategorieId) return FARBEN_MAP.grau;
    const kategorie = kategorien.find(k => k.record_id === kategorieId);
    return FARBEN_MAP[kategorie?.fields.farbe || 'grau'] || FARBEN_MAP.grau;
  }

  // KPIs berechnen
  const gesamtAusgaben = ausgaben.reduce((sum, a) => sum + (a.fields.betrag || 0), 0);
  const ausgabenDieserMonat = ausgaben.filter(a => {
    if (!a.fields.datum) return false;
    const datum = parseISO(a.fields.datum.split('T')[0]);
    const heute = new Date();
    return datum >= startOfMonth(heute) && datum <= endOfMonth(heute);
  });
  const ausgabenDieserMonatBetrag = ausgabenDieserMonat.reduce((sum, a) => sum + (a.fields.betrag || 0), 0);

  // Budget-Check für diesen Monat
  const budgetDieserMonat = budgets.filter(b => {
    if (b.fields.zeitraum_typ !== 'monatlich') return false;
    const heute = new Date();
    const gueltigAb = b.fields.gueltig_ab ? parseISO(b.fields.gueltig_ab) : null;
    const gueltigBis = b.fields.gueltig_bis ? parseISO(b.fields.gueltig_bis) : null;
    if (gueltigAb && heute < gueltigAb) return false;
    if (gueltigBis && heute > gueltigBis) return false;
    return true;
  });
  const gesamtBudget = budgetDieserMonat.reduce((sum, b) => sum + (b.fields.budgetbetrag || 0), 0);
  const budgetVerbleibend = gesamtBudget - ausgabenDieserMonatBetrag;
  const budgetProgress = gesamtBudget > 0 ? (ausgabenDieserMonatBetrag / gesamtBudget) * 100 : 0;

  // Ausgaben nach Kategorie gruppieren
  const ausgabenNachKategorie = ausgaben.reduce((acc, ausgabe) => {
    const kategorieId = extractRecordId(ausgabe.fields.kategorie);
    if (!kategorieId) return acc;
    const kategorieName = getKategorieName(ausgabe.fields.kategorie);
    const betrag = ausgabe.fields.betrag || 0;
    if (acc[kategorieName]) {
      acc[kategorieName] += betrag;
    } else {
      acc[kategorieName] = betrag;
    }
    return acc;
  }, {} as Record<string, number>);

  // Pie Chart Daten
  const pieChartData = Object.entries(ausgabenNachKategorie)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  // Ausgaben der letzten 30 Tage für Line Chart
  const heute = new Date();
  const vor30Tagen = new Date();
  vor30Tagen.setDate(heute.getDate() - 30);

  const ausgabenLetzten30Tage = ausgaben
    .filter(a => {
      if (!a.fields.datum) return false;
      const datum = parseISO(a.fields.datum.split('T')[0]);
      return datum >= vor30Tagen && datum <= heute;
    })
    .sort((a, b) => {
      const dateA = parseISO(a.fields.datum!.split('T')[0]);
      const dateB = parseISO(b.fields.datum!.split('T')[0]);
      return dateA.getTime() - dateB.getTime();
    });

  // Gruppiere nach Datum
  const ausgabenNachDatum = ausgabenLetzten30Tage.reduce((acc, ausgabe) => {
    const datum = ausgabe.fields.datum!.split('T')[0];
    const betrag = ausgabe.fields.betrag || 0;
    if (acc[datum]) {
      acc[datum] += betrag;
    } else {
      acc[datum] = betrag;
    }
    return acc;
  }, {} as Record<string, number>);

  const lineChartData = Object.entries(ausgabenNachDatum)
    .map(([datum, betrag]) => ({
      datum: format(parseISO(datum), 'dd.MM', { locale: de }),
      betrag,
    }))
    .slice(-14); // Letzte 14 Tage für bessere Lesbarkeit

  // Budget-Vergleich nach Kategorie
  const budgetVergleichData = budgets
    .filter(b => b.fields.zeitraum_typ === 'monatlich')
    .map(budget => {
      const kategorieId = extractRecordId(budget.fields.kategorie);
      if (!kategorieId) return null;
      const kategorieName = getKategorieName(budget.fields.kategorie);
      const budgetBetrag = budget.fields.budgetbetrag || 0;
      const ausgabeBetrag = ausgabenDieserMonat
        .filter(a => extractRecordId(a.fields.kategorie) === kategorieId)
        .reduce((sum, a) => sum + (a.fields.betrag || 0), 0);
      return {
        kategorie: kategorieName,
        budget: budgetBetrag,
        ausgaben: ausgabeBetrag,
        verbleibend: budgetBetrag - ausgabeBetrag,
      };
    })
    .filter(Boolean);

  // Letzte Transaktionen
  const letzteTransaktionen = [...ausgaben]
    .sort((a, b) => {
      const dateA = a.fields.datum ? parseISO(a.fields.datum.split('T')[0]) : new Date(0);
      const dateB = b.fields.datum ? parseISO(b.fields.datum.split('T')[0]) : new Date(0);
      return dateB.getTime() - dateA.getTime();
    })
    .slice(0, 5);

  // Loading State
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-lg text-muted-foreground">Lade Finanzdaten...</p>
        </div>
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              Fehler
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4">{error}</p>
            <Button onClick={loadData}>Erneut versuchen</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight">Finanzmanager</h1>
            <p className="text-muted-foreground mt-1">
              Behalte deine Ausgaben und Budgets im Blick
            </p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="lg" className="w-full md:w-auto">
                <PlusCircle className="mr-2 h-5 w-5" />
                Neue Ausgabe
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Neue Ausgabe erfassen</DialogTitle>
                <DialogDescription>
                  Erfasse eine neue Ausgabe in deinem Finanzmanager.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateAusgabe} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="datum">Datum *</Label>
                  <Input
                    id="datum"
                    type="date"
                    required
                    value={formData.datum}
                    onChange={(e) => setFormData({ ...formData, datum: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="betrag">Betrag (EUR) *</Label>
                  <Input
                    id="betrag"
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={formData.betrag}
                    onChange={(e) => setFormData({ ...formData, betrag: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="kategorie">Kategorie *</Label>
                  <Select
                    required
                    value={formData.kategorie}
                    onValueChange={(value) => setFormData({ ...formData, kategorie: value })}
                  >
                    <SelectTrigger id="kategorie">
                      <SelectValue placeholder="Kategorie wählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {kategorien.map(kat => (
                        <SelectItem key={kat.record_id} value={kat.record_id}>
                          {kat.fields.kategoriename || 'Unbenannt'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="beschreibung">Wofür?</Label>
                  <Input
                    id="beschreibung"
                    placeholder="z.B. Einkauf im Supermarkt"
                    value={formData.beschreibung}
                    onChange={(e) => setFormData({ ...formData, beschreibung: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="zahlungsort">Zahlungsort</Label>
                  <Input
                    id="zahlungsort"
                    placeholder="z.B. REWE"
                    value={formData.zahlungsort}
                    onChange={(e) => setFormData({ ...formData, zahlungsort: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="zahlungsmethode">Zahlungsmethode</Label>
                  <Select
                    value={formData.zahlungsmethode}
                    onValueChange={(value) => setFormData({ ...formData, zahlungsmethode: value })}
                  >
                    <SelectTrigger id="zahlungsmethode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(ZAHLUNGSMETHODE_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notizen">Notizen</Label>
                  <Textarea
                    id="notizen"
                    placeholder="Weitere Notizen..."
                    value={formData.notizen}
                    onChange={(e) => setFormData({ ...formData, notizen: e.target.value })}
                    rows={3}
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                    Abbrechen
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Speichern...
                      </>
                    ) : (
                      'Speichern'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* KPIs */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ausgaben diesen Monat</CardTitle>
              <Wallet className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{ausgabenDieserMonatBetrag.toFixed(2)} €</div>
              <p className="text-xs text-muted-foreground mt-1">
                {ausgabenDieserMonat.length} Transaktionen
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Monatliches Budget</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{gesamtBudget.toFixed(2)} €</div>
              <p className="text-xs text-muted-foreground mt-1">
                {budgetDieserMonat.length} aktive Budgets
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Verbleibendes Budget</CardTitle>
              {budgetVerbleibend >= 0 ? (
                <TrendingUp className="h-4 w-4 text-green-500" />
              ) : (
                <TrendingDown className="h-4 w-4 text-red-500" />
              )}
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${budgetVerbleibend < 0 ? 'text-red-500' : 'text-green-500'}`}>
                {budgetVerbleibend.toFixed(2)} €
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {budgetProgress.toFixed(0)}% verbraucht
              </p>
              {budgetProgress > 100 && (
                <Badge variant="destructive" className="mt-2">
                  Budget überschritten!
                </Badge>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Gesamt Ausgaben</CardTitle>
              <PieChartIcon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{gesamtAusgaben.toFixed(2)} €</div>
              <p className="text-xs text-muted-foreground mt-1">
                {ausgaben.length} Transaktionen insgesamt
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Ausgaben Trend */}
          <Card>
            <CardHeader>
              <CardTitle>Ausgaben der letzten 14 Tage</CardTitle>
              <CardDescription>Tägliche Ausgaben im Überblick</CardDescription>
            </CardHeader>
            <CardContent>
              {lineChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={lineChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="datum" />
                    <YAxis />
                    <Tooltip
                      formatter={(value: number) => `${value.toFixed(2)} €`}
                      labelStyle={{ color: 'black' }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="betrag"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      name="Betrag (EUR)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[300px] text-muted-foreground">
                  Keine Ausgaben in den letzten 14 Tagen
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ausgaben nach Kategorie */}
          <Card>
            <CardHeader>
              <CardTitle>Ausgaben nach Kategorie</CardTitle>
              <CardDescription>Verteilung aller Ausgaben</CardDescription>
            </CardHeader>
            <CardContent>
              {pieChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {pieChartData.map((entry, index) => {
                        const kategorie = kategorien.find(k => k.fields.kategoriename === entry.name);
                        const farbe = kategorie?.fields.farbe ? FARBEN_MAP[kategorie.fields.farbe] : FARBEN_MAP.grau;
                        return <Cell key={`cell-${index}`} fill={farbe} />;
                      })}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => `${value.toFixed(2)} €`}
                      contentStyle={{ backgroundColor: 'white', border: '1px solid #ccc' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[300px] text-muted-foreground">
                  Keine Ausgaben vorhanden
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Budget Vergleich */}
        {budgetVergleichData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Budget-Vergleich diesen Monat</CardTitle>
              <CardDescription>Budget vs. tatsächliche Ausgaben nach Kategorie</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={budgetVergleichData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="kategorie" />
                  <YAxis />
                  <Tooltip
                    formatter={(value: number) => `${value.toFixed(2)} €`}
                    contentStyle={{ backgroundColor: 'white', border: '1px solid #ccc' }}
                  />
                  <Legend />
                  <Bar dataKey="budget" fill="#10b981" name="Budget" />
                  <Bar dataKey="ausgaben" fill="#3b82f6" name="Ausgaben" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Letzte Transaktionen */}
        <Card>
          <CardHeader>
            <CardTitle>Letzte Transaktionen</CardTitle>
            <CardDescription>Die 5 neuesten Ausgaben</CardDescription>
          </CardHeader>
          <CardContent>
            {letzteTransaktionen.length > 0 ? (
              <div className="space-y-4">
                {letzteTransaktionen.map((ausgabe) => {
                  const kategorieName = getKategorieName(ausgabe.fields.kategorie);
                  const farbe = getKategorieFarbe(ausgabe.fields.kategorie);
                  const datum = ausgabe.fields.datum
                    ? format(parseISO(ausgabe.fields.datum.split('T')[0]), 'dd.MM.yyyy', { locale: de })
                    : 'Unbekannt';

                  return (
                    <div key={ausgabe.record_id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                      <div className="flex items-center gap-4">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: farbe }}
                        />
                        <div>
                          <p className="font-medium">{ausgabe.fields.beschreibung || 'Keine Beschreibung'}</p>
                          <p className="text-sm text-muted-foreground">
                            {kategorieName} • {datum}
                            {ausgabe.fields.zahlungsort && ` • ${ausgabe.fields.zahlungsort}`}
                          </p>
                          {ausgabe.fields.zahlungsmethode && (
                            <Badge variant="outline" className="mt-1">
                              {ZAHLUNGSMETHODE_LABELS[ausgabe.fields.zahlungsmethode] || ausgabe.fields.zahlungsmethode}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-lg">{(ausgabe.fields.betrag || 0).toFixed(2)} €</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Noch keine Ausgaben erfasst</p>
                <p className="text-sm mt-2">Klicke auf "Neue Ausgabe" um zu starten</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
