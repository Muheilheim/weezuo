# Weiwei Zuo — research homepage

English, German and Chinese academic homepage for Weiwei Zuo, Institute for Photovoltaics, University of Stuttgart.

Website: https://muheilheim.github.io/weezuo/ (English), https://muheilheim.github.io/weezuo/de.html (Deutsch), https://muheilheim.github.io/weezuo/zh.html (中文)

## Site contents

Biography, a compact tabbed calculator for combined resistance effects, bandgap–Jsc, EQE integration, PL-derived internal voltage and TRPL decay fitting with interactive plots and CSV export, three illustrated research themes, 48 journal publications, eight selected papers, citation details and BibTeX, Google Scholar statistics, university news, and public professional contact information.

The PL calculator accepts multi-column steady-state CSV/TSV/TXT spectra or pasted data, integrates them over a common wavelength interval, and compares them against a selected reference. Arbitrary-unit PL gives relative voltage changes; absolute internal voltage requires independent calibration. TRPL accepts time–intensity columns, fits empirical single/double exponentials and estimates relative transient internal voltage; absolute voltage requires an independently calibrated value at the transient reference time. Data stays in the browser.

Bandgap analysis reuses the existing EQE and PL imports and adds UV–Vis–NIR Tauc fitting and UPS/IPES onset arithmetic within the eight calculator tabs. It distinguishes optical intercepts, response edges, PL emission energies and electronic bandgaps, with explicit units, assumptions and independent energy offsets. PL includes clearly labelled synthetic reference spectra. Graph legends identify measured curves, fits and analysis conditions. TRPL uses joint multi-start double-exponential optimization; explicit header-unit conflicts are rejected. These calculators support model-based analysis, not instrument calibration or a guarantee of experimental accuracy.

The PL tab also provides PLQY-derived internal-voltage pseudo J-V: a single calibrated PLQY point with an assumed constant recombination ideality factor, or reconstruction from intensity-dependent PLQY. It reports iVoc, JG-normalized pFF, maximum power and pseudo-efficiency with labelled curves, measured-range coverage, synthetic reference data and CSV export. The method requires steady-state open-circuit measurements, consistent temperature/optics and an independently supplied radiative saturation current. A single PLQY point alone does not determine the curve shape; pseudo-efficiency is a model-derived quantity. Explicit CSV units are checked and unsupported or conflicting units are rejected.

EIS provides Nyquist and Bode plots, six equivalent circuits, complex residuals, local parameter intervals and an independent Lin-KK consistency screen. SCLC provides selected-scan log-log fits, an upper-transition V2 and classical apparent trap-density/mobility estimates with explicit units and assumptions. Both accept text-file imports and export settings, data and results as CSV. EIS/SCLC snapshots can be compared in module03. EIS Rs may initialize only series resistance after measured-area conversion and explicit selection. SCLC/PL/TRPL comparisons require user-matched sample IDs and retain independent calibration and fitting.

Module06 provides separate illuminated and single-temperature dark J-V modes. Dark analysis preserves measured signs and individual scans and reports bias-dependent J/I, rectification and resolution-limited bounds, local differential quantities, apparent n/J0, current-criterion voltages, log slopes and scan differences. Optional thickness enables nominal-field screening coordinates, without automatic barrier or mechanism identification. Qualified Rdiff0/Rsh and n/T may initialize module03 only through explicit actions; illuminated references remain independent of dark J0. Same-ID dark/EIS/SCLC/PL/TRPL comparisons retain source and conditions. A selected dark scan can load into SCLC, requiring an appropriate single-carrier device and material/window inputs before fitting. Data and quality metadata can be exported as CSV.

The standalone drawing.html structure studio provides ideal cubic, corner-sharing BX6 supercells, editable colors and visual radii, orthographic view controls, and local SVG/PNG export. A separate layered-device mode provides editable p-i-n/n-i-p example stacks, layer names/order/colors/visual thickness, assembled or exploded views, and optional ideal lattice details inspired by the homepage concept illustrations. Both modes share SVG/PNG export and keep independent state. All layer dimensions and opacities are schematic visual parameters. The drawing studio is separate from the eight analysis modules. No supplied reference-image files are included in the drawing page.

Crystal presets distinguish species using illustrative colors and visual sizes, not measured radii. Mixed compositions provide editable A-site Cs/Rb/K/MA/FA, B-site Pb/Sn/Ge and X-site I/Br/Cl fractions, each site summing to one without automatic normalization. Average-occupancy color sectors preserve the entered fractions; an optional discrete periodic supercell reports its realized finite-cell fractions and approximate schematic ordering. Unapplied or invalid crystal fractions block crystal export while the independent device mode remains available. The Cs0.05MA0.05FA0.9 example leaves I/Cl fractions unspecified for user input. No phase, lattice relaxation or stability prediction is made.

The website uses static HTML, CSS, and JavaScript with no frontend framework or external tracking script. German and Chinese static pages are generated from index.html with node qa/generate-language-pages.mjs; dynamic interface translations are in i18n.js. Publication titles and citation data retain their original wording. All website assets are stored in this repository. GitHub Pages can publish from the main branch and repository root. The .nojekyll file disables Jekyll processing.

## Diffraction and spectroscopy imports

The XRD angle input expects 2θ in degrees. For a column labelled `|q| (nm^-1)`, select **Thin films / in situ**, choose the radial q axis and set the input unit to nm⁻¹. A q or d-spacing header in an angle column stops the import.

While a sample is loading, CSV export pauses. If an import fails, the plot still identifies the previous sample. Load a valid replacement or choose **Use previous result** to resume export. The DSC and TGA datasets and each diffraction setup keep separate import states.

## Electrical analysis and batch comparison

Choose multiple CSV, TSV or TXT files in illuminated J–V, dark J–V, EIS or SCLC. The browser checks the files locally and lists input units and point counts. Check the experiment settings before selecting **Analyze batch**. Explicit headers supply each file's units. Files without units keep the fallback units from when the batch was selected. Editing a unit control changes that fallback. Opening another file leaves it unchanged. Group only measurements that share the other settings. The limit is 100 files, 2 MB per file and 40 MB in total.

A leading `#` is allowed on the column header before the first data point. For example, `# Frequency (Hz),Zreal (kΩ),Zimag (kΩ)` and `# Voltage (V),Current density (mA/cm²)` carry the same units as their unprefixed versions. Keep one header per file. Use commas, tabs or semicolons when column names contain spaces. Correct ambiguous or unsupported units before running the affected file.

Each J–V scan has its own row. SCLC uses the selected scan. The first successful file opens below the table. Select another row for detailed curves or export the whole summary as CSV, including warnings, failed files and settings. The batch exists only in this tab. Changing analysis settings clears previous batch results. Model transfers still require explicit user actions.

### Impedance spectroscopy

[Open the synthetic two-branch example](zh.html?eis-demo=cpe2#eis-analysis). The normal EIS entry starts empty. Single RC and Lin-KK examples use an ideal RC spectrum. The other examples include deterministic modulation of up to 0.3% on each component to make residuals visible.

Input columns are frequency (Hz or kHz), real impedance and signed or negated imaginary impedance (Ω or kΩ). Use 8–5,000 distinct positive frequencies. Enter both frequency bounds in Hz. Either bound may be blank. Measurements outside the inclusive fit window remain visible and are retained in the detailed CSV.

The browser implementation follows the circuit conventions in the [ElectroChem EIS guide](https://github.com/Sunnnnch/electro_data_process_tool/blob/main/docs/eis_fitting.md). Each family supports an ideal capacitor or a constant-phase element with admittance Q(jω)ⁿ.

| Family | Topology | Interpretation |
| --- | --- | --- |
| Single branch | Rs + (R ∥ Y) | τ = (RQ)^(1/n), Ceff = τ/R. For ideal C use n = 1 and Q = C. |
| Diffusion | Rs + ((R + W) ∥ Y) | Semi-infinite W = σ(1−j)/√ω. This branch has no single relaxation time. |
| Two branches | Rs + (R₁ ∥ Y₁) + (R₂ ∥ Y₂) | Ordered by increasing τ. Branch labels indicate order only. |

The bounded multistart Levenberg–Marquardt solver uses analytic complex derivatives. Uniform weighting treats the real and imaginary residuals equally across frequencies. Modulus weighting divides both components by d = max(|Z|, 10⁻⁶ median |Z|, 10⁻¹² Ω). Plots and exported residual fractions use **calculated minus input** divided by d, preserving the existing homepage sign convention. Complex R² uses the sum of squared distances to the complex mean. Approximate 95% marginal intervals use the local weighted Jacobian, SSE/(2N−P), and an approximate Student quantile. Bounds, poor conditioning, unresolved branches and nonconvergence can prevent estimation.

The independent [Lin-KK screen](https://impedancepy.readthedocs.io/en/latest/validation.html) uses real least squares on stacked real and imaginary components with log-spaced Debye terms and series resistive, inductive and capacitive terms. It requires at least ten frequencies across 2–12 decades. Up to 600 points and 30 Debye terms are used in the solve. All selected points contribute to the residual checks. The first tested order with relative RMS ≤ 2%, maximum ≤ 5% and μ ≥ 0.5 passes this heuristic. Otherwise the lowest-RMS candidate is shown for review. These thresholds evaluate finite-band consistency. They cannot establish the physical origin of an arc or validate an experiment.

## Sources and maintenance

- Institutional profile: https://www.ipv.uni-stuttgart.de/en/institute/team/Zuo/
- Google Scholar: https://scholar.google.com/citations?user=ynl-iTQAAAAJ&hl=en
- ORCID: https://orcid.org/0000-0002-9135-1628

The bibliography was checked on 2026-11-27. Citation statistics were checked on 2026-11-27. Duplicate records were consolidated, and two corrections are linked to the original papers. Author names follow publisher metadata; the 2014 Wei Zuo name variant is explained in its citation dialog.

Edit profile.js and the corresponding static text in index.html to update the biography. Citation statistics are loaded from scholar-metrics.json; no scheduled metric refresh is configured in this initial publication. API credentials must never be committed to this repository. Publication records and the downloadable bibliography require separate review when updated.

The portrait is from the institutional team profile. The three research-card images are conceptual illustrations generated with OpenAI's built-in image-generation tool and do not represent measured data. This repository does not grant rights to third-party images or article content.

## Calculator update — 8 November 2026

File controls now precede pasted data in UV–Vis, PL, EQE, TRPL and PLQY pseudo J–V. PL imports are expanded above calibration settings. Main calculations share a consistent button style, 44 px minimum height and keyboard-focus feedback. Recalculating loaded PL spectra preserves the selected interval and calibration values. PL guidance explains single-spectrum references and high backgrounds; explicit UV absorbance headers initialize the signal and axis controls. The underlying numerical equations are unchanged. Raw measurement files and local test reports are not included in this repository.

## Layout follow-up — 9 November 2026

The measurement calculators follow the established EQE/resistance layout: data import and parameters on the left, results and plots on the right. UV–Vis and UPS/IPES use the same shared shell; PL retains the existing sidebar. On narrow screens the sections stack. File controls stay above pasted data and primary calculation actions keep their common style. Script and stylesheet URLs include content versions in English, German and Chinese pages.

## Unified calculator workspaces — 9 November 2026

English, German and Chinese share a consistent input/result layout across the five main modules and ten tools. File import remains visible above editable data; calculations and exports have consistent panel positions. Summary metrics precede plots. UV retains its fixed result window, while EQE and PL bandgap subtools appear below their respective main panels and reuse the existing spectra. Parameters and results use independent scrolling on desktop and stack naturally on narrow screens. Numerical models and equations are unchanged.

The release package passes 387 interaction/import checks. Local browser checks cover 90 distinct language/viewport/tool combinations and keyboard scrolling, mode guards, empty-data feedback and the simulated 1.55 eV UV example. Physical phones, other browser engines and completed native CSV downloads were not tested in this release.


## Measured J-V and spectrum energy conversion — 9 November 2026

The sixth calculator imports two-column measured J-V or I-V text files, separates monotonic scans, and reports PCE, Jsc, Voc, FF and apparent differential Rs/Rsh with fit windows, counts and R². It supports voltage/current units, active area, irradiance, and CSV export. Intersections are interpolated without endpoint extrapolation. Apparent slope resistances are not unique equivalent-circuit parameters.

UV-Vis and PL reuse their imported spectra for nm-to-eV preview and export, preserving the original samples in increasing energy order. UV absorbance and absorption coefficient retain their ordinate values; PL offers a per-nm-to-per-eV Jacobian or horizontal-axis-only display. Bin counts require bin-width normalization before density conversion. User files remain in the browser.

Method references: Green, Solid-State Electronics 24 (1981), DOI 10.1016/0038-1101(81)90062-9; Smestad et al., Solar Energy Materials and Solar Cells 92 (2008), DOI 10.1016/j.solmat.2008.01.003; Tada, Physica Status Solidi A 215 (2018), DOI 10.1002/pssa.201800448; Mooney and Kambhampati, J. Phys. Chem. Lett. 4 (2013), DOI 10.1021/jz401508t, together with their official 2014 absorption correction, DOI 10.1021/jz502066v.


## Measured J–V comparison (2026-11-09)

Module 06 sends the selected measured scan to module 03 as a saved comparison snapshot. J–V/P–V overlays and a live Voc/Jsc/FF/PCE table keep measured and simulated values separate. An explicit starting-model action assumes the apparent slope resistances are circuit inputs, retains user-selected n/T, and algebraically calibrates ideal reference Jph and Voc to the measured endpoints. It is not a unique full-curve fit; incompatible or out-of-range inputs are rejected without clamping. CSV preserves scan provenance, fit windows and assumptions. Governing equation: Green (1981), doi:10.1016/0038-1101(81)90062-9; apparent-resistance limitation: Tada (2018), doi:10.1002/pssa.201800448.

## Signed-voltage measured curves (2026-11-10)

Module 06 accepts either voltage polarity. Voc retains its original sign; curves, power, slope fits and module 03 comparisons use the positive generating-voltage coordinate and retain signed provenance in the interface and CSV. Extra zero crossings are accepted only if all subsequent generating-current excursions remain at or below 0.1% of Jsc; the first crossing from 0 V is used with an explicit warning. This software threshold is not a calibrated instrument uncertainty. Ambiguous branches remain rejected. Valid input remains previewable when parameters cannot be extracted; no endpoint extrapolation is applied.

## Full calculator results (2026-11-10)

Results and charts expand with their content and scroll with the page. On wider screens the result column sets the row height; longer input forms scroll within the matching left column. On narrow screens input panels have a bounded height while result panels remain fully expanded. Numerical calculations are unchanged.

## Matching a spectrum to the Jsc model

Module 02 integrates the EQE over the available wavelengths. In module 01, the equivalent uniform EQE (%) is 100 × integrated Jsc / ideal Jsc at the chosen bandgap. The denominator comes from the AM1.5G step-edge model. The photon-weighted EQE in 02 uses the measured interval and can have a different denominator. A spectrum with incomplete coverage can underestimate Jsc.

Applying a match in 01 sets the percentage to two decimal places. Changing the bandgap or replacing the spectrum restores the prior input unless the user has edited it manually. The control rejects out-of-range values. The original spectrum remains available for a separate radiative-limit Voc calculation. The bandgap CSV records the matched source and currents while a match is active.

The calculator navigation link returns to the current tool. On small screens, each calculator has shortcuts between inputs and results. The publications archive keeps its search and year when switching between selected papers and the full list.
