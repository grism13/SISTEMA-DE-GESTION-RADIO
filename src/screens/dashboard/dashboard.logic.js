import {
  getState,
  selectProgramasEnriquecidos,
  selectTalentosEnriquecidos,
  selectHorariosConChoques,
} from '../../core/state.js';
import {
  ESTATUS_PROGRAMA,
  getTodayDayName,
  timeToMinutes,
} from '../../core/formatters.js';
import { navigate } from '../../core/router.js';
import { generateWeeklyPdfReport } from '../../components/pdf-report/pdf-report.service.js';
import { renderDashboardView } from './dashboard.view.js';

const dashboardUiState = {
  donutMode: 'estatus',
};

const ESTATUS_COLORS = {
  'Al aire': 'var(--color-status-aire)',
  'En proceso': 'var(--color-status-proceso)',
  Pendientes: 'var(--color-status-pendiente)',
  'Salió del aire': 'var(--color-status-fuera)',
};

const CATEGORY_COLORS = [
  'var(--color-brand-primary)',
  'var(--color-brand-accent)',
  'var(--color-info)',
  'var(--color-status-aire)',
  'var(--color-status-proceso)',
  'var(--color-status-fuera)',
];

function buildTasksViewModel(programas) {
  const pendingPrograms = programas
    .filter((p) => p.Estatus === 'En proceso' || p.Estatus === 'Pendientes')
    .slice(0, 6);

  const missingAds = programas
    .map((p) => {
      const faltantes = [];
      if (p.Pub_Historia !== 'Publicado') faltantes.push('Historia');
      if (p.Pub_Feed !== 'Publicado') faltantes.push('Feed');
      if (p.Pub_Video_Promo !== 'Publicado') faltantes.push('Video');
      return { id: p.ID_Programa, nombre: p.Nombre_Programa, faltantes };
    })
    .filter((item) => item.faltantes.length > 0 && item.faltantes.length <= 3)
    .slice(0, 6);

  const observations = programas
    .filter((p) => (p.Observaciones_Motivo || '').trim() !== '')
    .slice(0, 5);

  return { pendingPrograms, missingAds, observations };
}

function buildCareerStats(programas, talentos) {
  const careerMap = new Map();
  const ensure = (carrera) => {
    if (!careerMap.has(carrera)) {
      careerMap.set(carrera, { carrera, talentos: 0, programIds: new Set() });
    }
    return careerMap.get(carrera);
  };

  talentos.forEach((t) => {
    const key = (t.Carrera || '').trim() || t.Tipo_Talento || 'Sin especificar';
    ensure(key).talentos += 1;
  });

  programas.forEach((p) => {
    const seenCareers = new Set();
    (p.locutores || []).forEach((loc) => {
      const key = (loc.Carrera || '').trim() || loc.Tipo_Talento || 'Sin especificar';
      if (!seenCareers.has(key)) {
        seenCareers.add(key);
        ensure(key).programIds.add(p.ID_Programa);
      }
    });
  });

  return Array.from(careerMap.values())
    .map((entry) => ({
      carrera: entry.carrera,
      talentos: entry.talentos,
      programas: entry.programIds.size,
    }))
    .sort((a, b) => b.talentos - a.talentos || b.programas - a.programas);
}

function buildDonutViewModel(programas, mode) {
  if (mode === 'categoria') {
    const catCounts = new Map();
    programas.forEach((p) => {
      const cat = (p.Categoria || '').trim() || 'Sin categoría';
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    });
    const items = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, count], idx) => ({
        label,
        count,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      }));
    return { mode, items };
  }

  const items = ESTATUS_PROGRAMA.map((label) => ({
    label,
    count: programas.filter((p) => p.Estatus === label).length,
    color: ESTATUS_COLORS[label] || 'var(--color-brand-primary)',
  }));
  return { mode: 'estatus', items };
}

function buildTypeBreakdown(programas) {
  const counts = new Map();
  programas.forEach((p) => {
    const tipo = (p.Tipo_Programa || '').trim() || 'Sin definir';
    counts.set(tipo, (counts.get(tipo) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([tipo, count]) => ({ tipo, count }))
    .sort((a, b) => b.count - a.count);
}

function buildScheduleSummaryViewModel(programas, horarios) {
  const todayName = getTodayDayName();
  const todayBlocks = horarios
    .filter((h) => h.Dia_Semana === todayName)
    .sort((a, b) => timeToMinutes(a.Hora_Emision) - timeToMinutes(b.Hora_Emision))
    .map((h) => ({
      ID_Programa: h.ID_Programa,
      programaNombre: h.programa?.Nombre_Programa || h.ID_Programa,
      estatus: h.programa?.Estatus || '—',
      Hora_Emision: h.Hora_Emision,
    }));

  const nowMs = new Date().setHours(0, 0, 0, 0);
  const msPerDay = 86400000;
  const specialAlerts = programas
    .filter((p) => p.Tipo_Programa === 'Programación Especial' && p.Fecha_Limite)
    .map((p) => {
      const limitMs = new Date(`${String(p.Fecha_Limite).slice(0, 10)}T00:00:00`).getTime();
      const daysLeft = Math.ceil((limitMs - nowMs) / msPerDay);
      let badgeText = `En ${daysLeft} d`;
      if (daysLeft < 0) badgeText = 'Vencida';
      else if (daysLeft === 0) badgeText = 'Hoy';
      return { ...p, daysLeft, badgeText };
    })
    .filter((p) => !Number.isNaN(p.daysLeft) && p.daysLeft <= 14)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 5);

  return { todayName, todayBlocks, specialAlerts };
}

function buildDashboardViewModel(state) {
  const programas = selectProgramasEnriquecidos(state);
  const talentos = selectTalentosEnriquecidos(state);
  const horarios = selectHorariosConChoques(state);
  const byCareer = buildCareerStats(programas, talentos);

  return {
    tasks: buildTasksViewModel(programas),
    stats: {
      totalProgramas: programas.length,
      totalTalentos: talentos.length,
      byCareer,
    },
    donut: buildDonutViewModel(programas, dashboardUiState.donutMode),
    kpis: {
      alAire: programas.filter((p) => p.Estatus === 'Al aire').length,
      totalTalentos: talentos.length,
      emisionesSemanales: horarios.length,
      enProcesoPendientes: programas.filter(
        (p) => p.Estatus === 'En proceso' || p.Estatus === 'Pendientes'
      ).length,
    },
    breakdown: {
      careers: byCareer,
      types: buildTypeBreakdown(programas),
    },
    scheduleSummary: buildScheduleSummaryViewModel(programas, horarios),
  };
}

export function mountDashboardScreen(container) {
  const render = () => {
    const vm = buildDashboardViewModel(getState());
    container.innerHTML = renderDashboardView(vm);
  };

  const handleClick = (event) => {
    const modeBtn = event.target.closest('[data-dash-donut-mode]');
    if (modeBtn) {
      dashboardUiState.donutMode = modeBtn.dataset.dashDonutMode || 'estatus';
      render();
      return;
    }

    const pdfBtn = event.target.closest('[data-dash-action="generate-pdf"]');
    if (pdfBtn) {
      generateWeeklyPdfReport();
      return;
    }

    const progBtn = event.target.closest('[data-dash-program-id]');
    if (progBtn) {
      navigate('programas', {
        selectedId: progBtn.dataset.dashProgramId,
        focusContainer: true,
      });
    }
  };

  container.addEventListener('click', handleClick);
  render();

  return () => {
    container.removeEventListener('click', handleClick);
  };
}
