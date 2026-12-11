import {
  getState,
  selectProgramasEnriquecidos,
  selectTalentosEnriquecidos,
} from '../../core/state.js';
import {
  DIAS_SEMANA,
  ESTATUS_PROGRAMA,
  getProgramVisualMeta,
  getTodayDayName,
  normalizeTextKey,
  normalizeTime12h,
  timeToMinutes,
} from '../../core/formatters.js';
import { navigate } from '../../core/router.js';
import { generateWeeklyPdfReport } from '../../components/pdf-report/pdf-report.service.js';
import { renderDashboardView } from './dashboard.view.js';

const DASH_UI_STATE = {
  donutMode: 'estatus',
};

const DASH_ESTATUS_COLORS = {
  'Al aire': 'var(--color-status-aire)',
  'En proceso': 'var(--color-status-proceso)',
  Pendientes: 'var(--color-status-pendiente)',
  'Salió del aire': 'var(--color-status-fuera)',
};

const DASH_CATEGORY_COLORS = [
  'var(--color-brand-primary)',
  'var(--color-brand-accent)',
  'var(--color-info)',
  'var(--color-status-aire)',
  'var(--color-status-proceso)',
  'var(--color-status-fuera)',
];

function dashIsOnAir(prog) {
  return normalizeTextKey(prog?.Estatus) === 'al aire';
}

function dashToIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function dashGetMondayOfWeek(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const jsDay = copy.getDay();
  const diff = jsDay === 0 ? -6 : 1 - jsDay;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function dashParseFechasEspecificas(raw) {
  const unique = new Set();
  for (const part of String(raw || '').split(',')) {
    const clean = part.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) unique.add(clean);
  }
  return Array.from(unique);
}

function dashNormalizePieceStatus(raw, isFoto = false) {
  const norm = normalizeTextKey(raw);
  if (!norm || norm === 'sin empezar') return 'Sin empezar';
  if (norm === 'listo') return 'Listo';
  if (isFoto) return 'Sin empezar';
  if (norm === 'publicar' || norm === 'por publicar') return 'Por publicar';
  if (norm === 'publicado') return 'Publicado';
  return 'Sin empezar';
}

function dashComputeRedesEstadoGeneral(pieces) {
  const foto = dashNormalizePieceStatus(pieces.Foto, true);
  const historia = dashNormalizePieceStatus(pieces.Historia_Horario);
  const post = dashNormalizePieceStatus(pieces.Post);
  const video = dashNormalizePieceStatus(pieces.Video_Promocional);

  if (
    foto === 'Sin empezar' &&
    historia === 'Sin empezar' &&
    post === 'Sin empezar' &&
    video === 'Sin empezar'
  ) {
    return 'Sin empezar';
  }
  if (
    foto === 'Listo' &&
    historia === 'Publicado' &&
    post === 'Publicado' &&
    video === 'Publicado'
  ) {
    return 'Completo';
  }
  if (
    historia === 'Por publicar' ||
    post === 'Por publicar' ||
    video === 'Por publicar'
  ) {
    return 'Por publicar';
  }
  return 'En proceso';
}

function dashGetValidCategoriaName(prog, categoriasPrograma = []) {
  const raw = normalizeTextKey(prog?.Categoria);
  if (!raw) return '';
  const match = (categoriasPrograma || []).find(
    (c) => normalizeTextKey(c?.Nombre_Categoria) === raw
  );
  return match ? String(match.Nombre_Categoria || '').trim() : '';
}

function dashComputeRedesSummary(programas, controlRedes) {
  const byProg = new Map();
  for (const row of controlRedes || []) {
    const idProg = String(row?.ID_Programa || '').trim();
    if (idProg && !byProg.has(idProg)) byProg.set(idProg, row);
  }

  let completos = 0;
  let enProcesoCount = 0;
  const porPublicarAll = [];

  for (const prog of programas) {
    const row = byProg.get(prog.ID_Programa) || null;
    const Foto = dashNormalizePieceStatus(row?.Foto, true);
    const Historia_Horario = dashNormalizePieceStatus(row?.Historia_Horario);
    const Post = dashNormalizePieceStatus(row?.Post);
    const Video_Promocional = dashNormalizePieceStatus(row?.Video_Promocional);
    const estado = dashComputeRedesEstadoGeneral({
      Foto,
      Historia_Horario,
      Post,
      Video_Promocional,
    });

    if (estado === 'Completo') {
      completos += 1;
    } else if (estado === 'Por publicar') {
      const piezasPendientes = [];
      if (Historia_Horario === 'Por publicar') piezasPendientes.push('Historia');
      if (Post === 'Por publicar') piezasPendientes.push('Post');
      if (Video_Promocional === 'Por publicar') piezasPendientes.push('Video');
      porPublicarAll.push({
        id: prog.ID_Programa,
        nombre: prog.Nombre_Programa || prog.ID_Programa,
        piezasPendientes,
      });
    } else if (estado === 'En proceso') {
      enProcesoCount += 1;
    }
  }

  return {
    completos,
    enProcesoCount,
    porPublicarTotal: porPublicarAll.length,
    porPublicarList: porPublicarAll.slice(0, 5),
  };
}

function dashProjectProgramHorariosForDate(prog, dateIso, dayName, tiposPrograma) {
  const horarios = prog.horarios || [];
  if (horarios.length === 0) return [];
  const dayKey = normalizeTextKey(dayName);
  const meta = getProgramVisualMeta(prog, tiposPrograma);
  const isRotativo = normalizeTextKey(meta.tipo).includes('rotativo');

  if (!isRotativo) {
    return horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
  }

  const fechasEspecificas = dashParseFechasEspecificas(prog.Fechas_Especificas);
  if (fechasEspecificas.length > 0) {
    if (!fechasEspecificas.includes(dateIso)) return [];
    const byDay = horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
    if (byDay.length > 0) return byDay;
    const seen = new Set();
    return horarios.filter((h) => {
      const norm = normalizeTime12h(h.Hora_Emision);
      if (!norm || seen.has(norm)) return false;
      seen.add(norm);
      return true;
    });
  }

  const fInicio = String(prog.Fecha_Inicio || '').trim();
  const fLimite = String(prog.Fecha_Limite || '').trim();
  if (fInicio || fLimite) {
    if (fInicio && dateIso < fInicio) return [];
    if (fLimite && dateIso > fLimite) return [];
    return horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
  }

  return horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
}

function dashCountWeekOnAirCollisions(onAirProgramas, tiposPrograma) {
  const monday = dashGetMondayOfWeek(new Date());
  let collisions = 0;

  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const dateIso = dashToIsoDate(d);
    const dayName = DIAS_SEMANA[i];
    const dayTimes = [];

    for (const prog of onAirProgramas) {
      const slots = dashProjectProgramHorariosForDate(prog, dateIso, dayName, tiposPrograma);
      for (const h of slots) {
        const mins = timeToMinutes(h.Hora_Emision);
        if (mins !== null) dayTimes.push(mins);
      }
    }

    const collidedIdx = new Set();
    for (let a = 0; a < dayTimes.length; a += 1) {
      for (let b = a + 1; b < dayTimes.length; b += 1) {
        if (Math.abs(dayTimes[a] - dayTimes[b]) < 30) {
          collidedIdx.add(a);
          collidedIdx.add(b);
        }
      }
    }
    collisions += collidedIdx.size;
  }

  return collisions;
}

function dashBuildTodaySchedule(onAirProgramas, tiposPrograma) {
  const now = new Date();
  const todayIso = dashToIsoDate(now);
  const todayName = getTodayDayName();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const blocks = [];
  for (const prog of onAirProgramas) {
    const meta = getProgramVisualMeta(prog, tiposPrograma);
    const locutorText =
      (prog.locutores || []).map((l) => l.Nombre_Completo).filter(Boolean).join(', ') ||
      'Sin locutor asignado';
    const slots = dashProjectProgramHorariosForDate(prog, todayIso, todayName, tiposPrograma);

    for (const h of slots) {
      const normHora = normalizeTime12h(h.Hora_Emision);
      const startMin = timeToMinutes(normHora);
      if (startMin === null) continue;
      const isLiveNow = nowMinutes >= startMin && nowMinutes < startMin + 60;
      blocks.push({
        ID_Programa: prog.ID_Programa,
        programaNombre: prog.Nombre_Programa || prog.ID_Programa,
        Hora_Emision: normHora,
        startMin,
        locutorText,
        tipo: meta.tipo,
        color: meta.color,
        isLiveNow,
        isNextUp: false,
      });
    }
  }

  blocks.sort((a, b) => a.startMin - b.startMin || a.programaNombre.localeCompare(b.programaNombre));

  const nextIdx = blocks.findIndex((b) => !b.isLiveNow && b.startMin > nowMinutes);
  if (nextIdx >= 0) {
    blocks[nextIdx].isNextUp = true;
  }

  return { todayName, todayBlocks: blocks };
}

function dashBuildCareerStats(programas, talentos) {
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

function dashBuildDonutViewModel(programas, mode, tiposPrograma, categoriasPrograma) {
  if (mode === 'categoria') {
    const catCounts = new Map();
    for (const c of categoriasPrograma || []) {
      const nombre = String(c?.Nombre_Categoria || '').trim();
      if (nombre) catCounts.set(nombre, 0);
    }

    programas.forEach((p) => {
      const valid = dashGetValidCategoriaName(p, categoriasPrograma) || 'Sin categoría';
      catCounts.set(valid, (catCounts.get(valid) || 0) + 1);
    });

    const items = Array.from(catCounts.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([label, count], idx) => ({
        label,
        count,
        color:
          label === 'Sin categoría'
            ? '#94A3B8'
            : DASH_CATEGORY_COLORS[idx % DASH_CATEGORY_COLORS.length],
      }));
    return { mode, items };
  }

  if (mode === 'tipo') {
    const typeCounts = new Map();
    programas.forEach((p) => {
      const meta = getProgramVisualMeta(p, tiposPrograma);
      const label = meta.tipo || 'Sin definir';
      const prev = typeCounts.get(label) || { label, count: 0, color: meta.color };
      prev.count += 1;
      typeCounts.set(label, prev);
    });
    const items = Array.from(typeCounts.values()).sort((a, b) => b.count - a.count);
    return { mode, items };
  }

  const items = ESTATUS_PROGRAMA.map((label) => ({
    label,
    count: programas.filter((p) => p.Estatus === label).length,
    color: DASH_ESTATUS_COLORS[label] || 'var(--color-brand-primary)',
  }));
  return { mode: 'estatus', items };
}

function dashBuildTypeBreakdown(programas, tiposPrograma) {
  const counts = new Map();
  programas.forEach((p) => {
    const meta = getProgramVisualMeta(p, tiposPrograma);
    const tipo = meta.tipo || 'Sin definir';
    const prev = counts.get(tipo) || { tipo, count: 0, color: meta.color };
    prev.count += 1;
    counts.set(tipo, prev);
  });
  return Array.from(counts.values()).sort((a, b) => b.count - a.count);
}

function dashBuildAlertsViewModel(
  programas,
  onAirProgramas,
  redesSummary,
  weekCollisions,
  tiposPrograma,
  categoriasPrograma
) {
  const pendingAll = programas.filter(
    (p) => p.Estatus === 'En proceso' || p.Estatus === 'Pendientes'
  );

  const sinPortadaCount = onAirProgramas.filter(
    (p) =>
      !String(p.Imagen_Portada || '').trim() &&
      !String(p.Imagen_Portada_Url || '').trim() &&
      !String(p.Imagen_Portada_FileId || '').trim()
  ).length;

  const sinCategoriaCount = onAirProgramas.filter(
    (p) => !dashGetValidCategoriaName(p, categoriasPrograma)
  ).length;

  const nowMs = new Date().setHours(0, 0, 0, 0);
  const msPerDay = 86400000;
  const rotativosPorVencer = programas
    .filter((p) => {
      const meta = getProgramVisualMeta(p, tiposPrograma);
      return normalizeTextKey(meta.tipo).includes('rotativo') && String(p.Fecha_Limite || '').trim();
    })
    .map((p) => {
      const limitMs = new Date(`${String(p.Fecha_Limite).slice(0, 10)}T00:00:00`).getTime();
      const daysLeft = Math.ceil((limitMs - nowMs) / msPerDay);
      let badgeText = `En ${daysLeft} d`;
      if (daysLeft < 0) badgeText = 'Vencido';
      else if (daysLeft === 0) badgeText = 'Hoy';
      return {
        ID_Programa: p.ID_Programa,
        Nombre_Programa: p.Nombre_Programa,
        Fecha_Limite: p.Fecha_Limite,
        daysLeft,
        badgeText,
      };
    })
    .filter((p) => !Number.isNaN(p.daysLeft) && p.daysLeft <= 7)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 5);

  return {
    weekCollisions,
    redesPorPublicar: redesSummary.porPublicarList,
    redesPorPublicarTotal: redesSummary.porPublicarTotal,
    redesEnProcesoCount: redesSummary.enProcesoCount,
    pendingPrograms: pendingAll.slice(0, 5),
    pendingProgramsTotal: pendingAll.length,
    sinPortadaCount,
    sinCategoriaCount,
    rotativosPorVencer,
  };
}

function dashBuildTalentosBreakdown(talentos) {
  let est = 0;
  let prof = 0;
  let inv = 0;
  for (const t of talentos) {
    const tipo = normalizeTextKey(t?.Tipo_Talento);
    if (tipo === 'estudiante') est += 1;
    else if (tipo === 'profesor') prof += 1;
    else if (tipo === 'invitado') inv += 1;
  }
  return `${est} Est. · ${prof} Prof. · ${inv} Inv.`;
}

function dashBuildViewModel(state) {
  const data = state?.data || {};
  const programas = selectProgramasEnriquecidos(state);
  const talentos = selectTalentosEnriquecidos(state);
  const tiposPrograma = data.CONFIG_TIPOS_PROGRAMA || data.tiposPrograma || [];
  const categoriasPrograma =
    data.configCategoriasPrograma || data.CONFIG_CATEGORIAS_PROGRAMA || [];
  const controlRedes = data.controlRedes || data.CONTROL_REDES || [];

  const onAirProgramas = programas.filter(dashIsOnAir);
  const emisionesSemanales = onAirProgramas.reduce(
    (sum, p) => sum + (p.horarios || []).length,
    0
  );
  const weekCollisions = dashCountWeekOnAirCollisions(onAirProgramas, tiposPrograma);
  const redesSummary = dashComputeRedesSummary(programas, controlRedes);
  const byCareer = dashBuildCareerStats(programas, talentos);
  const typeBreakdown = dashBuildTypeBreakdown(programas, tiposPrograma);
  const tipoSummary = typeBreakdown
    .slice(0, 2)
    .map((t) => `${t.count} ${t.tipo}`)
    .join(' · ');

  return {
    alerts: dashBuildAlertsViewModel(
      programas,
      onAirProgramas,
      redesSummary,
      weekCollisions,
      tiposPrograma,
      categoriasPrograma
    ),
    stats: {
      totalProgramas: programas.length,
      totalTalentos: talentos.length,
      byCareer,
    },
    donut: dashBuildDonutViewModel(
      programas,
      DASH_UI_STATE.donutMode,
      tiposPrograma,
      categoriasPrograma
    ),
    kpis: {
      alAire: onAirProgramas.length,
      totalProgramas: programas.length,
      totalTalentos: talentos.length,
      talentosBreakdown: dashBuildTalentosBreakdown(talentos),
      emisionesSemanales,
      enProcesoPendientes: programas.filter(
        (p) => p.Estatus === 'En proceso' || p.Estatus === 'Pendientes'
      ).length,
      tipoSummary,
      redesCompletos: redesSummary.completos,
      redesPorPublicar: redesSummary.porPublicarTotal,
    },
    breakdown: {
      careers: byCareer,
      types: typeBreakdown,
    },
    scheduleSummary: dashBuildTodaySchedule(onAirProgramas, tiposPrograma),
  };
}

export function mountDashboardScreen(container) {
  const render = () => {
    const vm = dashBuildViewModel(getState());
    container.innerHTML = renderDashboardView(vm);
  };

  const handleClick = (event) => {
    const modeBtn = event.target.closest('[data-dash-donut-mode]');
    if (modeBtn) {
      DASH_UI_STATE.donutMode = modeBtn.dataset.dashDonutMode || 'estatus';
      render();
      return;
    }

    const pdfBtn = event.target.closest('[data-dash-action="generate-pdf"]');
    if (pdfBtn) {
      generateWeeklyPdfReport();
      return;
    }

    const navBtn = event.target.closest('[data-dash-nav]');
    if (navBtn) {
      navigate(navBtn.dataset.dashNav, { focusContainer: true });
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
