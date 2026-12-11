import { deleteRecord, saveRecord } from '../../core/api.js';
import {
  DIAS_SEMANA,
  escapeHtml,
  formatDateShort,
  generateNextId,
  getProgramVisualMeta,
  normalizeTextKey,
  normalizeTime12h,
  parseEnumList,
  timeToMinutes,
} from '../../core/formatters.js';
import { dispatch, getState } from '../../core/state.js';
import { validateHorario } from '../../core/validators.js';
import { openModal } from '../../components/modal/modal.view.js';
import { showToast } from '../../components/toast/toast.view.js';
import { renderHorariosView } from './horarios.view.js';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const SHORT_MONTH_NAMES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const SHORT_DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const horariosUiState = {
  viewMode: 'week',
  anchorDate: new Date(),
  progFilter: '',
  tipoFilter: '',
  categoriaFilter: '',
};

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(date, delta) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function getMondayOfWeek(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const jsDay = copy.getDay(); // 0=Sun..6=Sat
  const diff = jsDay === 0 ? -6 : 1 - jsDay;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function getDayNameFromDate(date) {
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  const idx = jsDay === 0 ? 6 : jsDay - 1;
  return DIAS_SEMANA[idx];
}

function isOnAirProgram(prog) {
  return normalizeTextKey(prog?.Estatus) === 'al aire';
}

function parseFechasEspecificas(raw) {
  const unique = new Set();
  for (const part of String(raw || '').split(',')) {
    const clean = part.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) unique.add(clean);
  }
  return Array.from(unique);
}

function getValidCategoriaName(prog, categoriasPrograma = []) {
  const raw = normalizeTextKey(prog?.Categoria);
  if (!raw) return '';
  const match = (categoriasPrograma || []).find(
    (c) => normalizeTextKey(c?.Nombre_Categoria) === raw
  );
  return match ? String(match.Nombre_Categoria || '').trim() : '';
}

function buildRotativoVigenciaText(prog) {
  const fInicio = String(prog?.Fecha_Inicio || '').trim();
  const fLimite = String(prog?.Fecha_Limite || '').trim();
  const fechas = parseFechasEspecificas(prog?.Fechas_Especificas).sort();
  const parts = [];
  if (fInicio && fLimite) {
    parts.push(`Del ${formatDateShort(fInicio)} al ${formatDateShort(fLimite)}`);
  } else if (fInicio) {
    parts.push(`Desde ${formatDateShort(fInicio)}`);
  } else if (fLimite) {
    parts.push(`Hasta ${formatDateShort(fLimite)}`);
  }
  if (fechas.length > 0) {
    parts.push(`${fechas.length} fecha(s) específica(s): ${fechas.map(formatDateShort).join(', ')}`);
  }
  return parts.join(' · ');
}

function prepareCalendarContext(state) {
  const data = state?.data || {};
  const allProgramas = data.PROGRAMAS || [];
  const allHorarios = data.HORARIOS || [];
  const allTalentos = data.TALENTOS || [];
  const tiposPrograma = data.CONFIG_TIPOS_PROGRAMA || data.tiposPrograma || [];
  const categoriasPrograma =
    data.configCategoriasPrograma || data.CONFIG_CATEGORIAS_PROGRAMA || [];

  const talentosMap = new Map(allTalentos.map((t) => [t.ID_Talento, t]));
  const onAirProgramas = allProgramas.filter(isOnAirProgram);

  const filteredProgramas = onAirProgramas.filter((prog) => {
    if (horariosUiState.progFilter && prog.ID_Programa !== horariosUiState.progFilter) {
      return false;
    }
    const visualMeta = getProgramVisualMeta(prog, tiposPrograma);
    if (
      horariosUiState.tipoFilter &&
      normalizeTextKey(visualMeta.tipo) !== normalizeTextKey(horariosUiState.tipoFilter)
    ) {
      return false;
    }
    if (
      horariosUiState.categoriaFilter &&
      normalizeTextKey(prog.Categoria) !== normalizeTextKey(horariosUiState.categoriaFilter)
    ) {
      return false;
    }
    return true;
  });

  const horariosByProg = new Map();
  for (const h of allHorarios) {
    const idProg = String(h?.ID_Programa || '').trim();
    if (!idProg) continue;
    const normHora = normalizeTime12h(h.Hora_Emision);
    const startMin = timeToMinutes(normHora);
    if (startMin === null) continue;
    if (!horariosByProg.has(idProg)) horariosByProg.set(idProg, []);
    horariosByProg.get(idProg).push({ ...h, Hora_Emision: normHora, startMin });
  }

  const enrichedProgramas = filteredProgramas.map((prog) => {
    const visualMeta = getProgramVisualMeta(prog, tiposPrograma);
    const isRotativo = normalizeTextKey(visualMeta.tipo).includes('rotativo');
    const locutores = parseEnumList(prog.Locutores)
      .map((id) => talentosMap.get(id))
      .filter(Boolean);
    const validCategoria = getValidCategoriaName(prog, categoriasPrograma);
    const fechasEspecificas = parseFechasEspecificas(prog.Fechas_Especificas);
    const fInicio = String(prog.Fecha_Inicio || '').trim();
    const fLimite = String(prog.Fecha_Limite || '').trim();
    return {
      prog,
      visualMeta,
      isRotativo,
      isSpecial: visualMeta.esEspecial,
      locutores,
      mainLocutor: locutores[0]?.Nombre_Completo || '',
      validCategoria,
      fechasEspecificas,
      fInicio,
      fLimite,
      hasPeriod: Boolean(fInicio || fLimite),
      hasSpecific: fechasEspecificas.length > 0,
      horarios: horariosByProg.get(prog.ID_Programa) || [],
    };
  });

  return {
    onAirProgramas,
    enrichedProgramas,
    tiposPrograma,
    categoriasPrograma,
  };
}

function projectEventsForDate(dateObj, ctx) {
  const dateIso = toIsoDate(dateObj);
  const dayName = getDayNameFromDate(dateObj);
  const dayKey = normalizeTextKey(dayName);
  const events = [];

  for (const item of ctx.enrichedProgramas) {
    if (item.horarios.length === 0) continue;

    let matchedHorarios = [];
    let isUnconfiguredRotativo = false;

    if (!item.isRotativo) {
      matchedHorarios = item.horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
    } else if (item.hasSpecific) {
      if (item.fechasEspecificas.includes(dateIso)) {
        const byDay = item.horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
        if (byDay.length > 0) {
          matchedHorarios = byDay;
        } else {
          const seenTimes = new Set();
          matchedHorarios = item.horarios.filter((h) => {
            if (seenTimes.has(h.Hora_Emision)) return false;
            seenTimes.add(h.Hora_Emision);
            return true;
          });
        }
      }
    } else if (item.hasPeriod) {
      const inStart = !item.fInicio || dateIso >= item.fInicio;
      const inEnd = !item.fLimite || dateIso <= item.fLimite;
      if (inStart && inEnd) {
        matchedHorarios = item.horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
      }
    } else {
      matchedHorarios = item.horarios.filter((h) => normalizeTextKey(h.Dia_Semana) === dayKey);
      if (matchedHorarios.length > 0) isUnconfiguredRotativo = true;
    }

    for (const h of matchedHorarios) {
      events.push({
        eventKey: `${dateIso}__${h.ID_Horario}`,
        dateIso,
        dayName,
        horario: h,
        prog: item.prog,
        programName: item.prog.Nombre_Programa || item.prog.ID_Programa,
        hora: h.Hora_Emision,
        startMin: h.startMin,
        color: item.visualMeta.color,
        tipo: item.visualMeta.tipo,
        categoria: item.validCategoria,
        locutores: item.locutores,
        mainLocutor: item.mainLocutor,
        isRotativo: item.isRotativo,
        isSpecial: item.isSpecial,
        isUnconfiguredRotativo,
        hasCollision: false,
        colIndex: 0,
        totalCols: 1,
      });
    }
  }

  events.sort((a, b) => a.startMin - b.startMin || a.programName.localeCompare(b.programName));

  // Mark collisions (same date, within < 30 min window)
  for (let i = 0; i < events.length; i += 1) {
    for (let j = i + 1; j < events.length; j += 1) {
      if (Math.abs(events[i].startMin - events[j].startMin) < 30) {
        events[i].hasCollision = true;
        events[j].hasCollision = true;
      }
    }
  }

  return events;
}

function assignParallelColumns(events) {
  if (!events.length) return events;
  const WINDOW = 30;
  // Build connected overlap clusters
  let cluster = [];
  let clusterEnd = -1;

  const flushCluster = (grp) => {
    if (!grp.length) return;
    const colsEnd = [];
    for (const ev of grp) {
      let placedCol = -1;
      for (let c = 0; c < colsEnd.length; c += 1) {
        if (colsEnd[c] <= ev.startMin) {
          placedCol = c;
          break;
        }
      }
      if (placedCol === -1) {
        placedCol = colsEnd.length;
        colsEnd.push(ev.startMin + WINDOW);
      } else {
        colsEnd[placedCol] = ev.startMin + WINDOW;
      }
      ev.colIndex = placedCol;
    }
    const total = colsEnd.length;
    for (const ev of grp) ev.totalCols = total;
  };

  for (const ev of events) {
    if (cluster.length === 0 || ev.startMin < clusterEnd) {
      cluster.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.startMin + WINDOW);
    } else {
      flushCluster(cluster);
      cluster = [ev];
      clusterEnd = ev.startMin + WINDOW;
    }
  }
  flushCluster(cluster);
  return events;
}

function formatWeekRangeTitle(monday) {
  const sunday = addDays(monday, 6);
  const d1 = monday.getDate();
  const d2 = sunday.getDate();
  const m1 = SHORT_MONTH_NAMES[monday.getMonth()];
  const m2 = SHORT_MONTH_NAMES[sunday.getMonth()];
  const y1 = monday.getFullYear();
  const y2 = sunday.getFullYear();

  if (y1 !== y2) return `${d1} ${m1} ${y1} – ${d2} ${m2} ${y2}`;
  if (m1 !== m2) return `${d1} ${m1} – ${d2} ${m2} ${y1}`;
  return `${d1} – ${d2} ${m1} ${y1}`;
}

function buildWeekModel(anchorDate, ctx, eventRegistry) {
  const monday = getMondayOfWeek(anchorDate);
  const now = new Date();
  const todayIso = toIsoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let minHour = 6;
  let maxHour = 23;
  let weekCollisions = 0;

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const dateObj = addDays(monday, i);
    const dateIso = toIsoDate(dateObj);
    const events = assignParallelColumns(projectEventsForDate(dateObj, ctx));
    for (const ev of events) {
      eventRegistry.set(ev.eventKey, ev);
      const h = Math.floor(ev.startMin / 60);
      if (h < minHour) minHour = h;
      if (h > maxHour) maxHour = h;
      if (ev.hasCollision) weekCollisions += 1;
    }
    return {
      dateIso,
      dayName: DIAS_SEMANA[i],
      shortName: SHORT_DAY_NAMES[i],
      dayNumber: dateObj.getDate(),
      isToday: dateIso === todayIso,
      events,
    };
  });

  return {
    rangeTitle: formatWeekRangeTitle(monday),
    weekCollisions,
    weekData: {
      weekDays,
      startHour: minHour,
      endHour: maxHour,
      nowMinutes,
      todayIso,
    },
  };
}

function buildMonthModel(anchorDate, ctx, eventRegistry) {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = getMondayOfWeek(firstOfMonth);
  const todayIso = toIsoDate(new Date());

  // 6 weeks (42 days) or 5 weeks if month fits cleanly
  const lastOfMonth = new Date(year, month + 1, 0);
  const totalSpanDays = Math.ceil((lastOfMonth - gridStart) / 86400000) + 1;
  const cellCount = totalSpanDays > 35 ? 42 : 35;

  const cells = Array.from({ length: cellCount }, (_, i) => {
    const dateObj = addDays(gridStart, i);
    const dateIso = toIsoDate(dateObj);
    const events = projectEventsForDate(dateObj, ctx);
    for (const ev of events) eventRegistry.set(ev.eventKey, ev);
    return {
      dateIso,
      dayName: getDayNameFromDate(dateObj),
      dayNumber: dateObj.getDate(),
      isOutside: dateObj.getMonth() !== month,
      isToday: dateIso === todayIso,
      hasCollision: events.some((e) => e.hasCollision),
      events,
    };
  });

  return {
    rangeTitle: `${MONTH_NAMES[month]} ${year}`,
    monthData: { cells },
  };
}

function buildYearModel(anchorDate, ctx) {
  const year = anchorDate.getFullYear();
  const todayIso = toIsoDate(new Date());

  const months = Array.from({ length: 12 }, (_, m) => {
    const first = new Date(year, m, 1);
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    const jsDay = first.getDay();
    const leadingBlanks = jsDay === 0 ? 6 : jsDay - 1;

    const cells = [];
    for (let b = 0; b < leadingBlanks; b += 1) cells.push(null);

    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(year, m, d);
      const dateIso = toIsoDate(dateObj);
      const events = projectEventsForDate(dateObj, ctx);
      cells.push({
        dateIso,
        dayNumber: d,
        isToday: dateIso === todayIso,
        eventCount: events.length,
        hasRotativoOrSpecial: events.some((ev) => ev.isRotativo || ev.isSpecial),
      });
    }

    return {
      monthIndex: m,
      monthName: MONTH_NAMES[m],
      cells,
    };
  });

  return {
    rangeTitle: String(year),
    yearData: { months },
  };
}

function openHorarioFormModal({ existingHorario = null, prefillDay = '', prefillTime = '' } = {}, onDone) {
  const state = getState();
  const onAirProgramas = (state.data.PROGRAMAS || []).filter(isOnAirProgram);
  const isEdit = Boolean(existingHorario?.ID_Horario);

  if (onAirProgramas.length === 0) {
    showToast({
      message: 'No hay programas con estatus "Al aire". Activa al menos un programa primero.',
      type: 'warning',
    });
    return;
  }

  const progOptions = onAirProgramas
    .map(
      (p) =>
        `<option value="${escapeHtml(p.ID_Programa)}" ${existingHorario?.ID_Programa === p.ID_Programa ? 'selected' : ''}>${escapeHtml(p.Nombre_Programa)}</option>`
    )
    .join('');

  const daysHtml = isEdit
    ? `<select id="hor-single-dia" class="select">${DIAS_SEMANA.map(
        (d) => `<option value="${d}" ${existingHorario.Dia_Semana === d ? 'selected' : ''}>${d}</option>`
      ).join('')}</select>`
    : `<div class="dias-check-grid">${DIAS_SEMANA.map(
        (d) =>
          `<label class="dias-check-item"><input type="checkbox" name="hor-dias" value="${d}" ${prefillDay === d ? 'checked' : ''} /><span>${d}</span></label>`
      ).join('')}</div>`;

  const initialHora = existingHorario?.Hora_Emision || prefillTime || '';

  openModal({
    title: isEdit ? `Editar Horario (${existingHorario.ID_Horario})` : 'Nuevo Horario',
    bodyHtml: `
      <form id="hor-modal-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="hor-prog-sel">Programa (Al aire) *</label>
          <select id="hor-prog-sel" class="select">${progOptions}</select>
        </div>
        <div class="form-field">
          <span class="form-label">${isEdit ? 'Día *' : 'Días de emisión *'}</span>
          ${daysHtml}
        </div>
        <div class="form-field">
          <label class="form-label" for="hor-hora-inp">Hora de emisión (hh:mm AM/PM) *</label>
          <input id="hor-hora-inp" class="input" type="text" placeholder="08:30 AM" value="${escapeHtml(initialHora)}" />
        </div>
        <p id="hor-form-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="hor-modal-form" class="btn btn-primary" id="btn-save-hor">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#hor-modal-form');
      const errEl = panel.querySelector('#hor-form-err');
      const saveBtn = panel.querySelector('#btn-save-hor');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        errEl.hidden = true;
        const idProg = panel.querySelector('#hor-prog-sel').value;
        const horaRaw = panel.querySelector('#hor-hora-inp').value;
        const selectedDays = isEdit
          ? [panel.querySelector('#hor-single-dia').value]
          : Array.from(panel.querySelectorAll('input[name="hor-dias"]:checked')).map((c) => c.value);

        if (selectedDays.length === 0) {
          errEl.textContent = 'Selecciona al menos un día.';
          errEl.hidden = false;
          return;
        }

        const existingAll = getState().data.HORARIOS;
        const recordsToSave = [];
        let collisionCount = 0;

        for (const dia of selectedDays) {
          const draft = {
            ID_Horario: existingHorario?.ID_Horario || '',
            ID_Programa: idProg,
            Dia_Semana: dia,
            Hora_Emision: horaRaw,
          };
          const check = validateHorario(draft, existingAll);
          if (!check.valid) {
            errEl.textContent = Object.values(check.errors)[0];
            errEl.hidden = false;
            return;
          }
          if (check.collision) collisionCount += 1;
          recordsToSave.push({ ...draft, Hora_Emision: check.normalizedHora });
        }

        saveBtn.disabled = true;
        try {
          for (const rec of recordsToSave) {
            if (!rec.ID_Horario) {
              rec.ID_Horario = generateNextId('HOR', getState().data.HORARIOS, 'ID_Horario');
            }
            const saved = await saveRecord('HORARIOS', rec);
            const finalRec = saved?.ID_Horario ? saved : rec;
            dispatch({ type: 'UPSERT_RECORD', entity: 'HORARIOS', record: finalRec, idField: 'ID_Horario' });
          }
          if (collisionCount > 0) {
            showToast({
              message: `Guardado con ${collisionCount} choque(s) de horario detectado(s).`,
              type: 'warning',
              duration: 5000,
            });
          } else {
            showToast({ message: 'Horario(s) guardado(s).', type: 'success' });
          }
          close();
          onDone();
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar el horario.';
          errEl.hidden = false;
          saveBtn.disabled = false;
        }
      });
    },
  });
}

function openEventDetailModal(ev, onChanged) {
  const locutoresText = ev.locutores.length
    ? ev.locutores.map((l) => l.Nombre_Completo).filter(Boolean).join(', ')
    : 'Sin locutores asignados';
  const vigenciaText = ev.isRotativo ? buildRotativoVigenciaText(ev.prog) : '';

  openModal({
    title: ev.programName,
    bodyHtml: `
      <div class="gcal-detail-stripe" style="background-color:${escapeHtml(ev.color)};"></div>
      <div class="gcal-detail-meta">
        <div style="display:flex; flex-wrap:wrap; gap:var(--space-2);">
          ${
            ev.tipo
              ? `<span class="badge" style="color:${escapeHtml(ev.color)}; border:1px solid ${escapeHtml(ev.color)}; background:transparent;">${escapeHtml(ev.tipo)}</span>`
              : ''
          }
          ${ev.categoria ? `<span class="badge badge--info">${escapeHtml(ev.categoria)}</span>` : ''}
          ${ev.hasCollision ? '<span class="badge badge--pendiente">⚠ Choque de horario</span>' : ''}
        </div>
        <p><strong>Día y hora:</strong> ${escapeHtml(ev.dayName)} (${escapeHtml(formatDateShort(ev.dateIso))}) · ${escapeHtml(ev.hora)}</p>
        <p><strong>Locutores:</strong> ${escapeHtml(locutoresText)}</p>
        ${vigenciaText ? `<p><strong>Vigencia rotativa:</strong> ${escapeHtml(vigenciaText)}</p>` : ''}
        ${ev.isUnconfiguredRotativo ? '<p class="form-hint">Programa rotativo sin periodo ni fechas específicas configuradas aún.</p>' : ''}
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cerrar</button>
      <button type="button" class="btn btn-secondary" id="btn-detail-edit-hor">Editar horario</button>
      <button type="button" class="btn btn-danger" id="btn-detail-del-hor">Eliminar horario</button>
    `,
    onMount: (panel, close) => {
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);
      panel.querySelector('#btn-detail-edit-hor')?.addEventListener('click', () => {
        close();
        openHorarioFormModal({ existingHorario: ev.horario }, onChanged);
      });
      panel.querySelector('#btn-detail-del-hor')?.addEventListener('click', async () => {
        const id = ev.horario.ID_Horario;
        if (!window.confirm(`¿Eliminar el horario de "${ev.programName}" (${ev.dayName} ${ev.hora})?`)) {
          return;
        }
        try {
          await deleteRecord('HORARIOS', id);
          dispatch({ type: 'DELETE_RECORD', entity: 'HORARIOS', id, idField: 'ID_Horario' });
          showToast({ message: 'Horario eliminado.', type: 'success' });
          close();
          onChanged();
        } catch (err) {
          showToast({ message: err.message || 'No se pudo eliminar.', type: 'error' });
        }
      });
    },
  });
}

function openDayEventsModal(dateIso, dayName, events, onChanged) {
  const listHtml = events.length
    ? events
        .map(
          (ev) => `
          <button
            type="button"
            class="gcal-month-pill ${ev.hasCollision ? 'is-collision' : ''}"
            style="--event-color:${escapeHtml(ev.color)}; padding:0.45rem 0.65rem; font-size:var(--text-xs);"
            data-day-ev-key="${escapeHtml(ev.eventKey)}"
          >
            <span class="gcal-month-pill-time">${escapeHtml(ev.hora)}</span>
            <span class="gcal-month-pill-name">${escapeHtml(ev.programName)}</span>
            ${ev.hasCollision ? '<span style="margin-left:auto; color:#b91c1c;">⚠</span>' : ''}
          </button>
        `
        )
        .join('')
    : '<p class="form-hint">Sin emisiones para este día.</p>';

  openModal({
    title: `${dayName} · ${formatDateShort(dateIso)}`,
    bodyHtml: `<div style="display:flex; flex-direction:column; gap:var(--space-2);">${listHtml}</div>`,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cerrar</button>
      <button type="button" class="btn btn-primary" id="btn-day-modal-add">+ Nuevo Horario</button>
    `,
    onMount: (panel, close) => {
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);
      panel.querySelector('#btn-day-modal-add')?.addEventListener('click', () => {
        close();
        openHorarioFormModal({ prefillDay: dayName }, onChanged);
      });
      panel.querySelectorAll('[data-day-ev-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ev = events.find((item) => item.eventKey === btn.dataset.dayEvKey);
          if (ev) {
            close();
            openEventDetailModal(ev, onChanged);
          }
        });
      });
    },
  });
}

export function mountHorariosScreen(container) {
  const paint = () => {
    const state = getState();
    const ctx = prepareCalendarContext(state);
    const eventRegistry = new Map();

    let viewModel;
    if (horariosUiState.viewMode === 'month') {
      viewModel = buildMonthModel(horariosUiState.anchorDate, ctx, eventRegistry);
    } else if (horariosUiState.viewMode === 'year') {
      viewModel = buildYearModel(horariosUiState.anchorDate, ctx);
    } else {
      viewModel = buildWeekModel(horariosUiState.anchorDate, ctx, eventRegistry);
    }

    renderHorariosView(container, {
      uiState: horariosUiState,
      onAirProgramas: ctx.onAirProgramas,
      tiposPrograma: ctx.tiposPrograma,
      categoriasPrograma: ctx.categoriasPrograma,
      rangeTitle: viewModel.rangeTitle,
      weekCollisions: viewModel.weekCollisions || 0,
      weekData: viewModel.weekData,
      monthData: viewModel.monthData,
      yearData: viewModel.yearData,
    });

    // Temporal navigation
    container.querySelector('#cal-btn-today')?.addEventListener('click', () => {
      horariosUiState.anchorDate = new Date();
      paint();
    });
    container.querySelector('#cal-btn-prev')?.addEventListener('click', () => {
      const d = horariosUiState.anchorDate;
      if (horariosUiState.viewMode === 'month') {
        horariosUiState.anchorDate = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      } else if (horariosUiState.viewMode === 'year') {
        horariosUiState.anchorDate = new Date(d.getFullYear() - 1, d.getMonth(), 1);
      } else {
        horariosUiState.anchorDate = addDays(d, -7);
      }
      paint();
    });
    container.querySelector('#cal-btn-next')?.addEventListener('click', () => {
      const d = horariosUiState.anchorDate;
      if (horariosUiState.viewMode === 'month') {
        horariosUiState.anchorDate = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      } else if (horariosUiState.viewMode === 'year') {
        horariosUiState.anchorDate = new Date(d.getFullYear() + 1, d.getMonth(), 1);
      } else {
        horariosUiState.anchorDate = addDays(d, 7);
      }
      paint();
    });

    // View mode switch
    container.querySelectorAll('[data-cal-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        horariosUiState.viewMode = btn.dataset.calView;
        paint();
      });
    });

    // Filters
    container.querySelector('#hor-prog-filter')?.addEventListener('change', (e) => {
      horariosUiState.progFilter = e.target.value;
      paint();
    });
    container.querySelector('#hor-tipo-filter')?.addEventListener('change', (e) => {
      horariosUiState.tipoFilter = e.target.value;
      paint();
    });
    container.querySelector('#hor-categoria-filter')?.addEventListener('change', (e) => {
      horariosUiState.categoriaFilter = e.target.value;
      paint();
    });

    // New schedule
    container.querySelector('#btn-new-horario')?.addEventListener('click', () => {
      openHorarioFormModal({}, paint);
    });

    // Event clicks (Week & Month)
    container.querySelectorAll('[data-open-event]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const ev = eventRegistry.get(btn.dataset.openEvent);
        if (ev) openEventDetailModal(ev, paint);
      });
    });

    // Quick-add on empty week slot or month cell
    container.querySelectorAll('[data-quick-day]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (
          e.target.closest('[data-open-event]') ||
          e.target.closest('[data-jump-week]') ||
          e.target.closest('[data-open-day]')
        ) {
          return;
        }
        openHorarioFormModal(
          {
            prefillDay: el.dataset.quickDay || '',
            prefillTime: el.dataset.quickTime || '',
          },
          paint
        );
      });
    });

    // Month "+N más"
    container.querySelectorAll('[data-open-day]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const dateIso = btn.dataset.openDay;
        const cell = viewModel.monthData?.cells.find((c) => c.dateIso === dateIso);
        if (cell) openDayEventsModal(cell.dateIso, cell.dayName, cell.events, paint);
      });
    });

    // Jump to week (from Month day number or Year day)
    container.querySelectorAll('[data-jump-week]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        horariosUiState.anchorDate = parseIsoDate(btn.dataset.jumpWeek);
        horariosUiState.viewMode = 'week';
        paint();
      });
    });

    // Jump to month (from Year view month title)
    container.querySelectorAll('[data-jump-month]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const year = horariosUiState.anchorDate.getFullYear();
        horariosUiState.anchorDate = new Date(year, Number(btn.dataset.jumpMonth), 1);
        horariosUiState.viewMode = 'month';
        paint();
      });
    });
  };

  paint();
  return null;
}
