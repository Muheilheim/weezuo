/* Data import, peak detection and reference matching for the spectroscopy workspace. */
(function (global) {
  "use strict";

  const MAX_LINES = 120000;
  const MAX_TABLE_VALUE = 1e15;
  const defaults = {
    xrd: {tolerance: 0.18, threshold: 4, wavelength: 1.5406, substrate: "auto"},
    ftir: {tolerance: 8, threshold: 5, ordinate: "absorbance"},
    raman: {tolerance: 3, threshold: 4, laser: ""}
  };
  const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

  function value(token, decimalComma) {
    let input = token.trim().replace(/^"([^"]*)"$/, "$1").replace(/\u2212/g, "-");
    if (decimalComma) input = input.replace(",", ".");
    return numberPattern.test(input) ? Number(input) : NaN;
  }

  function split(line) {
    if (line.includes("\t")) return [line.split("\t"), true, "tab"];
    if (line.includes(";")) return [line.split(";"), true, "semicolon"];
    if (line.includes(",")) {
      // A whitespace-separated decimal-comma pair is unambiguous.
      const words = line.split(/\s+/);
      if (words.length >= 2 && words.every(word => /^[-+]?\d+,\d+(?:e[-+]?\d+)?$/i.test(word))) {
        return [words, true, "space"];
      }
      return [line.split(","), false, "comma"];
    }
    return [line.split(/\s+/), false, "space"];
  }

  function readTable(text, widths = [2], headers) {
    if (text.length > 8 * 1024 * 1024) throw Error("sizeError");
    const rows = [];
    function rememberHeader(line) {
      if (!headers) return;
      if (headers.length === 8) headers.shift();
      headers.push(line.slice(0, 512));
    }
    let delimiter, width;
    for (const lineText of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
      const line = lineText.trim();
      if (!line) continue;
      if (/^(?:#|\/\/|%)/.test(line)) {
        if (!delimiter) rememberHeader(line);
        continue;
      }
      const [columns, commas, type] = split(line);
      const x = value(columns[0], commas);
      const row = columns.map(token => value(token, commas));
      if (!widths.includes(columns.length) || row.some(number => !Number.isFinite(number))) {
        if (delimiter || !Number.isNaN(x)) throw Error("formatError");
        rememberHeader(line);
        continue;
      }
      if (delimiter && (type !== delimiter || width !== columns.length)) throw Error("delimiterError");
      if (row.some(number => Math.abs(number) > MAX_TABLE_VALUE)) throw Error("axisError");
      delimiter = type;
      width = columns.length;
      rows.push(row);
      if (rows.length > MAX_LINES) throw Error("sizeError");
    }
    return rows;
  }

  function headerColumn(headers, index, width) {
    return (headers ?? []).map(line => {
      const [columns] = split(line.replace(/^\s*(?:#|\/\/)\s*/, ""));
      return columns.length === width ? columns[index].toLowerCase() : "";
    }).filter(Boolean).join(" ");
  }

  function xrdDomain(x, axis, qInputUnit) {
    return axis === "q" ? x >= 0 && x <= (qInputUnit === "nm^-1" ? 1000 : 100) : x >= 0 && x < 180;
  }

  function checkAngleHeaders(headers, column = 0) {
    for (const line of headers) {
      const text = line.normalize("NFKC").replace(/^[\s#%/\uFEFF]+/, "");
      const fields = column && !/[\t;,]/.test(text) ? text.split(/\s+/) : text.split(/[\t;,]/);
      const label = (fields[column] ?? "").trim().replace(/^["']\s*/, "").replace(/^[|∣‖∥]+\s*/, "");
      if (/^(?:q(?:xy|[xyz])?|d(?:[ _-]?spacing)?|scattering[ _-]?vector|momentum[ _-]?transfer|netzebenenabstand|散射矢量|晶面间距)(?:$|[^a-z])/i.test(label)) throw Error("xrdAxisConflict");
    }
  }

  function parse(text, mode, axis = "angle", qInputUnit) {
    const rows = [], headers = [];
    let direction = 0, repeats = 0, duplicateCount = 0;
    const data = readTable(text, [2], headers);
    if (mode === "xrd" && axis === "angle") checkAngleHeaders(headers);
    for (const [x, y] of data) {
      const domain = mode === "xrd" ? xrdDomain(x, axis, qInputUnit) :
        mode === "ftir" ? x > 0 && x <= 25000 : Math.abs(x) <= 20000;
      if (!domain) throw Error("axisError");
      const previous = rows.at(-1);
      const step = previous ? Math.sign(x - previous[0]) : 0;
      if (previous && !step) {
        repeats += 1;
        duplicateCount += 1;
        previous[1] += (y - previous[1]) / repeats;
        continue;
      }
      if (direction && step !== direction) throw Error("orderError");
      if (step) direction = step;
      rows.push([x, y]);
      repeats = 1;
    }
    if (rows.length < 5) throw Error("pointsError");
    if (direction < 0) rows.reverse();
    return {points: rows, duplicates: duplicateCount, direction, headers};
  }

  function ftirOrdinateHint({points, headers}) {
    const label = headerColumn(headers, 1, 2);
    if (/\babsorbance\b|\babsorbanz\b|吸光度/.test(label)) return "absorbance";
    if (/%\s*t\b|\bt\s*%|\btransmittance\b|\btransmission\b|透[过射]率/.test(label)) return "transmittance";
    const stride = Math.max(1, Math.floor(points.length / 250));
    const sample = points.filter((_, index) => index % stride === 0).map(point => point[1]).sort((a, b) => a - b);
    return sample[0] > 0 && sample.at(-1) <= 120 && sample[Math.floor(sample.length / 2)] > 10 ? "transmittance" : null;
  }

  function decode(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le", {fatal: true}).decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be", {fatal: true}).decode(bytes);
    try {
      return new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    } catch {
      return new TextDecoder("gb18030", {fatal: true}).decode(bytes);
    }
  }

  async function readFile(file) {
    if (file.size > 8 * 1024 * 1024) throw Error("sizeError");
    return decode(await file.arrayBuffer());
  }

  function absorbanceFromTransmittance(percent) {
    if (percent <= 0) throw Error("transmittanceError");
    return 2 - Math.log10(percent);
  }

  function transmittanceFromAbsorbance(absorbance) {
    const percent = 10 ** (2 - absorbance);
    if (!(percent > 0 && percent <= MAX_TABLE_VALUE)) throw Error("ftirConversionRange");
    return percent;
  }

  function convertFtirOrdinate(points, target) {
    const convert = target === "transmittance" ? transmittanceFromAbsorbance : absorbanceFromTransmittance;
    return points.map(([x, y]) => [x, convert(y)]);
  }

  function signal(points, mode, settings) {
    if (mode !== "ftir" || settings.ordinate !== "transmittance") return points.map(point => point[1]);
    return points.map(([, percent]) => absorbanceFromTransmittance(percent));
  }

  function baseline(values, mode) {
    // Estimate the background on a coarse grid, then suppress positive curvature at peak sites.
    const bins = Math.max(1, Math.min(24, Math.floor(values.length / 24)));
    const anchors = [];
    for (let b = 0; b < bins; b += 1) {
      const from = Math.floor(b * values.length / bins);
      const to = Math.floor((b + 1) * values.length / bins);
      const sorted = values.slice(from, to).sort((a, b) => a - b);
      anchors.push([(from + to - 1) / 2, sorted[Math.floor((sorted.length - 1) * 0.2)]]);
    }
    const width = mode === "xrd" ? 2 : 4;
    for (let step = Math.min(width, Math.floor((anchors.length - 1) / 2)); step > 0; step -= 1) {
      const heights = anchors.map(anchor => anchor[1]);
      for (let i = step; i < anchors.length - step; i += 1) {
        anchors[i][1] = Math.min(heights[i], (heights[i - step] + heights[i + step]) / 2);
      }
    }
    let next = 1;
    return values.map((_, index) => {
      if (index <= anchors[0][0]) return anchors[0][1];
      while (next < anchors.length && index > anchors[next][0]) next += 1;
      if (next === anchors.length) return anchors.at(-1)[1];
      const [xa, ya] = anchors[next - 1];
      const [xb, yb] = anchors[next];
      return ya + (yb - ya) * (index - xa) / (xb - xa);
    });
  }

  function lowerBound(points, target) {
    let left = 0, right = points.length;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (points[mid][0] < target) left = mid + 1;
      else right = mid;
    }
    return left;
  }

  function nearbySummit(points, smooth, index, radius) {
    const step = smooth[index - 1] > smooth[index] ? -1 : smooth[index + 1] > smooth[index] ? 1 : 0;
    if (!step) return index;
    let apex = index;
    while (apex + step > 0 && apex + step < smooth.length - 1 && smooth[apex + step] > smooth[apex]) {
      apex += step;
      if (Math.abs(points[apex][0] - points[index][0]) > radius) return index;
    }
    return smooth[apex + step] <= smooth[apex] ? apex : index;
  }

  function detect(points, mode, settings) {
    const raw = signal(points, mode, settings);
    // Apply the three-point filter to the detection signal, independently of the displayed curve.
    const smooth = raw.map((y, i) => (i > 0 && i < raw.length - 1 ? (raw[i - 1] + 2 * y + raw[i + 1]) / 4 : y));
    const bg = baseline(smooth, mode);
    const corrected = smooth.map((y, i) => y - bg[i]);
    const maximum = corrected.reduce((max, y) => Math.max(max, y), 0);
    if (!(maximum > 0)) return {peaks: [], raw};
    const minimum = maximum * settings.threshold / 100;
    const scanWidth = points.at(-1)[0] - points[0][0];
    const radius = Math.max(settings.tolerance * 2.8, scanWidth * 0.024);
    const flank = Math.max(8, Math.ceil(points.length / 15));
    const possibilities = [];
    for (let i = 1; i < corrected.length - 1; i += 1) {
      if (corrected[i] < minimum || corrected[i] < corrected[i - 1] || corrected[i] <= corrected[i + 1]) continue;
      const x = points[i][0];
      const low = Math.min(i - 1, Math.max(0, i - flank, lowerBound(points, x - radius)));
      const high = Math.min(points.length - 1, i + flank, lowerBound(points, x + radius));
      let left = corrected[i], right = corrected[i];
      for (let j = i - 1; j >= low; j -= 1) {
        left = Math.min(left, corrected[j]);
        if (corrected[j] > corrected[i]) break;
      }
      for (let j = i + 1; j <= high; j += 1) {
        right = Math.min(right, corrected[j]);
        if (corrected[j] > corrected[i]) break;
      }
      const prominence = corrected[i] - Math.max(left, right);
      if (prominence < Math.max(minimum * 0.5, maximum * 0.012)) continue;
      let apex = i;
      while (apex > 0 && corrected[apex - 1] === corrected[i]) apex -= 1;
      apex = Math.floor((apex + i) / 2);
      possibilities.push({apex, prominence});
    }
    const peaks = [];
    const separation = settings.tolerance * 0.8;
    possibilities.sort((a, b) => b.prominence - a.prominence);
    for (const {apex, prominence} of possibilities) {
      const i = nearbySummit(points, smooth, apex, settings.tolerance * 0.4);
      const [x, y] = points[i];
      if (peaks.some(existing => Math.abs(existing.x - x) < separation)) continue;
      const half = corrected[apex] / 2;
      let left = apex, right = apex;
      while (left > 0 && corrected[left - 1] >= half) left -= 1;
      while (right < corrected.length - 1 && corrected[right + 1] >= half) right += 1;
      const wideBand = points[right][0] - points[left][0] >= scanWidth / 12;
      peaks.push({i, x, y, signal: raw[i], height: corrected[apex], prominence, wideBand});
      if (peaks.length === 100) break;
    }
    peaks.sort((a, b) => a.x - b.x);
    return {peaks, raw};
  }

  function angleFromD(d, wavelength) {
    const sine = wavelength / (2 * d);
    return sine > 0 && sine < 1 ? 360 / Math.PI * Math.asin(sine) : NaN;
  }

  function spacing(x, wavelength, axis = "angle") {
    if (x <= 0) return NaN;
    return axis === "q" ? 2 * Math.PI / x : wavelength / (2 * Math.sin(x * Math.PI / 360));
  }

  function referenceLines(group, mode, settings) {
    return group.peaks.map(entry => {
      if (mode === "xrd") {
        const [d, intensity, label] = entry;
        const center = settings.axis === "d" ? d :
          settings.axis === "q" ? 2 * Math.PI / d : angleFromD(d, settings.wavelength);
        return {low: center, high: center, center, d, intensity, label, location: group.location, note: group.note};
      }
      const [low, high, center, label, location, note] = entry;
      return {low, high, center, label, location, note};
    }).filter(line => Number.isFinite(line.low));
  }

  function matchesForGroup(group, lines, peaks, min, max, settings) {
    const inRange = lines.filter(line => line.high >= min && line.low <= max);
    const edges = [];
    for (const line of inRange) {
      for (const peak of peaks) {
        const distance = Math.max(line.low - peak.x, peak.x - line.high, 0);
        const error = settings.toleranceMode === "relative" ? 100 * distance / line.center : distance;
        if (error <= settings.tolerance) {
          const centerOffset = line.center == null ? null : peak.x - line.center;
          edges.push({line, peak, distance, centerOffset, error});
        }
      }
    }
    edges.sort((a, b) => a.error - b.error ||
      Math.abs(a.centerOffset ?? 0) - Math.abs(b.centerOffset ?? 0) ||
      b.peak.prominence - a.peak.prominence);
    const usedLines = new Set(), usedPeaks = new Set(), hits = [];
    for (const match of edges) {
      if (usedLines.has(match.line) || usedPeaks.has(match.peak)) continue;
      usedLines.add(match.line);
      usedPeaks.add(match.peak);
      hits.push(match);
    }
    const supporting = hits.filter(hit => !!group.substrate || !hit.peak.blank);
    const meanOffset = supporting.reduce((sum, hit) => sum + hit.error, 0) / (supporting.length || 1);
    const strongest = inRange.reduce((max, line) => Math.max(max, line.intensity ?? 0), 0);
    const strongestMissing = strongest > 0 && !hits.some(hit => hit.line.intensity === strongest);
    return {group, inRange, hits, supporting, meanOffset, strongestMissing, outOfRange: lines.length - inRange.length};
  }

  function validGroup(group, mode, settings) {
    if (mode !== "xrd" || !group.substrate || settings.substrate === "auto") return true;
    return settings.substrate === group.substrate;
  }

  function identity(group, mode) {
    return mode === "xrd" ? group.id : group.name;
  }

  function comparePeaks(peaks, blankPeaks, mode, settings, groups, min, max) {
    const byPeak = new Map();
    for (const peak of peaks) {
      peak.blank = !!blankPeaks?.some(item => Math.abs(item.x - peak.x) <= settings.tolerance);
      byPeak.set(peak, new Map());
    }
    const candidates = [];
    const pool = groups.filter(group => validGroup(group, mode, settings));
    for (const group of pool) {
      const lines = referenceLines(group, mode, settings);
      const candidate = matchesForGroup(group, lines, peaks, min, max, settings);
      if (!candidate.hits.length) continue;
      candidates.push(candidate);
      for (const hit of candidate.hits) {
        const references = byPeak.get(hit.peak);
        const family = identity(group, mode);
        const existing = references.get(family);
        const item = {id: group.id, name: group.name, group, hit};
        if (!existing || hit.error < existing.hit.error) references.set(family, item);
      }
    }
    candidates.sort((a, b) => b.supporting.length - a.supporting.length ||
      (settings.axis === "d" ? 0 : b.supporting.length / b.inRange.length - a.supporting.length / a.inRange.length) ||
      a.meanOffset - b.meanOffset);
    for (const peak of peaks) {
      peak.references = Array.from(byPeak.get(peak).values()).sort((a, b) => a.hit.error - b.hit.error);
      peak.status = peak.blank ? "blankOverlap" : peak.references.length > 1 ? "overlap" :
        peak.references.length ? "matched" : "unassigned";
    }
    return {candidates, groupCount: pool.length};
  }

  function analyze(points, blankPoints, mode, settings, groups) {
    const sample = detect(points, mode, settings);
    const blank = blankPoints ? detect(blankPoints, mode, settings) : null;
    const comparison = comparePeaks(sample.peaks, blank?.peaks, mode, settings, groups, points[0][0], points.at(-1)[0]);
    return {...sample, blank, ...comparison};
  }

  function compareSpacings(points, tolerance, groups, toleranceMode = "absolute") {
    const peaks = points.map(([x, y]) => ({x, y, prominence: y}));
    const result = comparePeaks(peaks, null, "xrd", {axis: "d", tolerance, toleranceMode, substrate: "auto"},
      groups, -Infinity, Infinity);
    const signatures = new Map();
    for (const candidate of result.candidates) {
      const key = JSON.stringify(candidate.supporting.map(hit => hit.peak.x).sort((a, b) => a - b));
      if (!signatures.has(key)) signatures.set(key, []);
      signatures.get(key).push(candidate);
    }
    for (const peers of signatures.values()) {
      for (const candidate of peers) candidate.ambiguous = peers.length > 1;
    }
    return {peaks, ...result};
  }

  // Keep the match arrays in the same order as reference groups, including missing values.
  const referenceEvidenceHeaders = ["reference_models", "reference_centers", "reference_range_min",
    "reference_range_max", "reference_d_A", "reference_delta", "reference_delta_pct", "reference_hkl_or_band",
    "reference_type", "reference_source_urls", "reference_distance_to_range"];
  function referenceEvidence(peak, relative = false) {
    const matches = peak.references ?? [];
    const fields = [
      ref => ref.group.model, ref => ref.hit.line.center, ref => ref.hit.line.low, ref => ref.hit.line.high,
      ref => ref.hit.line.d, ref => ref.hit.centerOffset,
      ref => relative ? 100 * ref.hit.centerOffset / ref.hit.line.d : null,
      ref => ref.hit.line.label, ref => ref.group.kind, ref => ref.group.url, ref => ref.hit.distance
    ];
    return fields.map(read => matches.length ? JSON.stringify(matches.map(read)) : "");
  }

  const api = {defaults, parse, readTable, headerColumn, checkAngleHeaders, ftirOrdinateHint, convertFtirOrdinate, readFile, xrdDomain,
    analyze, compareSpacings, detect, spacing, lowerBound, referenceEvidenceHeaders, referenceEvidence};
  if (typeof module === "object" && module.exports) module.exports = api;
  else global.PhaseModel = api;
})(typeof window === "undefined" ? globalThis : window);
