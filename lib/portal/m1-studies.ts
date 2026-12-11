/**
 * Module 1 — the studies, as data.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHERE EVERY NUMBER IN THIS FILE COMES FROM
 *
 *  `MM1_Latest_workbook_v3.3UK_2022.xlsm` — the RJG Master Molder I workbook
 *  (creator Paul Mandeville, last modified 2023-06-21). Each entry below is one
 *  study tab from that workbook:
 *
 *    START tab          -> the two groups: Machine Validation, Process Development
 *    <study> C17/C19..  -> `purpose`, verbatim intent
 *    <study> B28/B33..  -> `steps`, the numbers trimmed to the procedure
 *    <study> B16/B17..  -> `target`, the workbook's own pass criterion
 *    <study> B18/B20..  -> `targetNote`, the "suggested target" sentence
 *    <study> C24..      -> `equipment`
 *
 *  ── Why this is typed data and not prose in the lesson body ─────────────
 *  A study has five parts that must stay consistent: the purpose, the steps,
 *  the target, the equipment and the formula. Written as prose they drift —
 *  the lesson says "within 3%" and the table beside it says 5%. Expressed as
 *  one record, the lesson text, the reference table and the quiz all read the
 *  same field, so a correction lands everywhere at once.
 *
 *  ── What is deliberately NOT here ──────────────────────────────────────
 *  The workbook's VBA, its password lock, its revision log and the ROI form are
 *  the trainer's own instrument, not course content. Nor are the sample
 *  tonnage factors in `Screw Speed` reproduced as if they were the plant's own
 *  material list — that tab itself says "for reference only, always check
 *  against the supplier's data sheet".
 * ════════════════════════════════════════════════════════════════════════
 */

/** Which half of the START menu a study belongs to. */
export type StudyGroup = 'validation' | 'development';

/** One study, ported from one workbook tab. */
export interface Study {
  /** Matches the curriculum lesson slug, so a lesson can find its study. */
  readonly slug: string;
  /** The workbook's tab name, so a trainer can go to the same place. */
  readonly tab: string;
  readonly title: string;
  readonly group: StudyGroup;
  /** `C…` — what the test is for, in the workbook's words. */
  readonly purpose: string;
  /** The pass criterion, as the workbook states it. */
  readonly target: string;
  /** The workbook's own footnote about that target, when it has one. */
  readonly targetNote?: string;
  /** What the test produces that a later study or the process sheet consumes. */
  readonly produces: string;
  /** What must be true before the test means anything. */
  readonly prerequisite: string;
  /** `C…` equipment lines. */
  readonly equipment: readonly string[];
  /** The numbered procedure, trimmed to the instruction. */
  readonly steps: readonly string[];
  /** The arithmetic the sheet performs, when it is more than a subtraction. */
  readonly formula?: string;
  /** The decision the result drives. */
  readonly decision: string;
}

/**
 * Machine validation — the five studies in the START tab's left column.
 *
 * `START!C4` labels that column "Machine Validation" and lists exactly these
 * five, in this order. Four further studies that read like validation — melt
 * temperature, water flow, platen's partner mould deflection, and cavity
 * imbalance — are in the workbook's right-hand column under "Process
 * Development", and are filed there below. Following the source's own split
 * matters: a course that renames the columns cannot be checked against the tab.
 *
 * ── Why the order still differs slightly from the menu ──────────────────
 * The menu lists speed linearity first. This file lists the check ring first,
 * because every downstream study measures a weight and a leaking ring makes
 * that weight wrong — the `prerequisite` field is the edge in that graph, and
 * the lessons follow it.
 */
export const ALL_STUDIES: readonly Study[] = [
  {
    slug: 'injection-speed-linearity',
    tab: 'Inj. Speed Linearity',
    title: 'Injection speed linearity',
    group: 'validation',
    purpose:
      'To determine how closely the setting on a machine\u2019s controller aligns with what the machine is able to produce. The results should be retained in the tool or process records.',
    target: 'Set speed and actual fill time must track each other in a straight line.',
    targetNote:
      'The workbook plots the ten shots and reads the line, rather than testing a single percentage. A machine whose delivered speed curves away at the top of its range cannot be asked for \u201cthe same speed\u201d as another machine.',
    produces:
      'A table of set speed against actual fill time, and the range in which the machine delivers what it was told.',
    prerequisite: 'A closed-loop first-stage machine and a mould that produces a fill-only short shot.',
    equipment: ['Injection moulding machine with closed-loop, first-stage injection'],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Turn off pack and hold (pressure and time).',
      'Raise the injection timer to the machine\u2019s maximum setting.',
      'Gradually increase the injection speed and raise the transfer position to produce a fill-only short shot at the machine\u2019s fastest velocity setpoint.',
      'Produce a shot, and record the shot size, decompression, and V\u2192P transfer position.',
      'Consider this Shot #1, and record the Set Speed and Actual Fill Time.',
      'Select 9 additional speeds ranging from fast to slow, and record them in the \u201cSet Speed\u201d column for shots #2\u201310.',
      'For shots #2\u201310, produce part(s) at each selected speed, and record the corresponding Actual Fill Times.',
    ],
    formula:
      'Percent deviation = [(actual average speed \u2212 set speed) \u00f7 set speed] \u00d7 100, computed shot by shot \u2014 the workbook\u2019s own cell. Actual average speed comes from the measured fill time and the stroke, not from the controller.',
    decision:
      'Any setting outside the linear range is unavailable, whatever the controller accepts. Process sheets are written inside the range the machine actually delivered.',
  },
  {
    slug: 'load-sensitivity',
    tab: 'Load Sensitivity',
    title: 'Load sensitivity',
    group: 'validation',
    purpose: 'To determine to what degree the moulding machine is sensitive to a change in load.',
    target: 'Target percent change \u2264 \u00b15.00% (imperial) or \u00b17.25% (metric).',
    targetNote:
      '\u201cLess than +/\u2013 5.00% when using English Imperial units, or less than +/\u2013 7.25% when using Metric units.\u201d The two numbers are the same tolerance written in two unit systems; using the imperial figure on a metric machine is a common and invisible error.',
    produces:
      'The percentage by which fill time and peak pressure move when the same shot is fired into a purge plate instead of the mould.',
    prerequisite: 'Speed linearity proven, so the two shots are genuinely delivered at the same speed.',
    equipment: [
      'Injection moulding machine with closed-loop, first-stage injection',
      'Purge plate (not necessary for all machines)',
    ],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Turn off pack and hold (pressure and time).',
      'Produce a fill-only short shot and record the corresponding Fill Time and Peak Fill Pressure.',
      'Retract the injection unit.',
      'Install the purge plate.',
      'Produce a shot into the purge plate and record the corresponding Fill Time and Peak Fill Pressure.',
      'Insert the recorded values into the equations and calculate the result.',
    ],
    formula:
      'Percent change = |in-mould value \u2212 open value| / in-mould value \u00d7 100, applied to both fill time and peak pressure.',
    decision:
      'A machine outside the tolerance is not trusted to hold a process across a load change \u2014 which is exactly what happens when a mould runs hotter, a gate wears, or a different mould is booked.',
  },
  {
    slug: 'check-ring-repeatability',
    tab: 'Dyn Check Ring',
    title: 'Check ring repeatability',
    group: 'validation',
    purpose:
      'To determine the consistency of the check ring\u2019s seal and to investigate potential leakage.',
    target: 'Percent variation \u2264 3%.',
    targetNote: '\u201cSuggested target percent variation: 3% or less.\u201d',
    produces: 'Shot-to-shot weight of ten fill-only short shots, and the variation across them.',
    prerequisite: 'Pack and hold off, cooling time raised to keep the cycle honest.',
    equipment: [
      'Injection moulding machine with closed-loop, first-stage injection',
      'Part weighing scale accurate within 1% of total part weight',
    ],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Turn off pack and hold (pressure and time).',
      'Increase the cooling time to compensate for any change in cycle time.',
      'Produce 10 fill-only short shots.',
      'For each shot, weigh and record the parts (including gates and runners if present).',
      'Insert the recorded values into the equation and calculate the result.',
    ],
    formula:
      'Percent variation = (maximum shot weight \u2212 minimum shot weight) / average shot weight \u00d7 100.',
    decision:
      'A leaking check ring makes every short-shot study downstream meaningless, because the shot size the machine reports is not the shot size it delivered. Fix the ring before trusting any weight.',
  },
  {
    slug: 'pressure-response',
    tab: 'Pressure Response',
    title: 'Pressure response',
    group: 'validation',
    purpose:
      'To determine the responsiveness of the transition from first-stage (velocity) to second-stage (pressure).',
    target: 'Pressure response \u2264 0.20.',
    targetNote: '\u201cSuggested target pressure response: 0.20 or less.\u201d',
    produces:
      'T1/P1 at V\u2192P transfer and T2/P2 where hold pressure becomes stable, and the response ratio between them.',
    prerequisite: 'A data acquisition device on the machine, and a process that has stabilised.',
    equipment: [
      'Injection moulding machine with closed-loop, first-stage injection',
      'Data Acquisition Device',
    ],
    steps: [
      'Install the Data Acquisition Device.',
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II or DECOUPLED MOLDING\u00ae III process.',
      'Produce shots until the process stabilises.',
      'Record the time and the pressure at V\u2192P transfer (T1 and P1).',
      'Record the time and the pressure at the point where the hold pressure becomes stable (T2 and P2).',
      'Insert the recorded values into the equation and calculate the result.',
    ],
    formula:
      'Pressure response = (T2 \u2212 T1) / (P2 \u2212 P1): the time the machine takes per unit of pressure change at transfer.',
    decision:
      'A slow response means the mould sees a pressure ramp, not a step \u2014 so the last part filled is packed differently from the first. This is a machine finding, and it caps how tight a hold window the mould can be given.',
  },
  {
    slug: 'platen-deflection',
    tab: 'Platen Deflection',
    title: 'Platen deflection',
    group: 'validation',
    purpose:
      'To determine the amount of stationary platen deflection during the moulding cycle. The results should be retained in the tool or process records.',
    target: 'No fixed figure: \u201cacceptable value should be determined by the tool designer\u201d.',
    targetNote:
      'That is the workbook\u2019s own cell, and it is the right answer: a platen\u2019s acceptable deflection depends on the mould it carries. The study produces the reading; the tool designer sets the limit; the records hold both.',
    produces: 'The deflection reading at the centre of the stationary platen during pack and hold.',
    prerequisite: 'A dial indicator on a magnetic base with an adjustable arm.',
    equipment: ['Injection moulding machine with a mould', 'Dial indicator on a magnetic base with an adjustable arm'],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Install the indicator: the magnetic base on the machine, the dial indicator in contact with the stationary platen near the centre.',
      'Zero out the indicator.',
      'Run 5 cycles and record the amount of platen deflection during pack and hold.',
    ],
    decision:
      'Deflection at the platen centre is the difference between the clamp force the machine reports and the clamp force the mould receives. It belongs beside the clamp study, not in a separate folder.',
  },
  {
    slug: 'cavity-imbalance',
    tab: 'Cavity Imbalance',
    title: 'Dynamic cavity imbalance',
    group: 'development',
    purpose: 'To determine the amount of imbalance within a multi-cavity mould.',
    target: 'Percent variation < 6.00%.',
    targetNote: '\u201cSuggested target percent variation: less than 6.00%.\u201d',
    produces:
      'Each cavity weighed separately at fast, medium and slow speed, and the fastest speed with an acceptable spread.',
    prerequisite: 'Check ring proven, so a weight difference is the mould and not the machine.',
    equipment: [
      'Injection moulding machine with closed-loop, first-stage injection',
      'Part weighing scale accurate within 1% of total part weight',
    ],
    steps: [
      'Determine a fast, medium, and slow injection speed.',
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process, starting at a fast speed.',
      'Turn off pack and hold (pressure and time).',
      'Produce a fill-only short shot.',
      'Weigh and record each cavity\u2019s part weight individually. Do not include the weight of gates or runners.',
      'Repeat the process for the selected medium and slow injection speeds.',
      'Insert the recorded values into the equations and calculate the results.',
      'Use the results to help determine an optimal injection speed.',
    ],
    formula:
      'Percent variation across cavities = (heaviest \u2212 lightest) / average \u00d7 100, computed at each of the three speeds.',
    decision:
      '\u201cSuggested optimal injection speed is the fastest speed with an acceptable imbalance.\u201d Speed is the lever: imbalance usually closes as the fill is driven faster, so long as it stays inside the linear range.',
  },
  {
    slug: 'mould-deflection',
    tab: 'Mold Deflection',
    title: 'Mould deflection',
    group: 'development',
    purpose:
      'To determine the amount of mould deflection (flex) during pack and hold. This test should be performed whenever mould integrity is in question.',
    target: 'Recorded, not judged: the reading goes into the tool records.',
    targetNote:
      'Again no pass figure. The workbook wording is \u201cwhenever mould integrity is in question\u201d \u2014 a judgement call, not a schedule.',
    produces: 'Deflection between the injection unit and the mould under full clamp and full nozzle force.',
    prerequisite: 'Full clamp force and full nozzle forward force, and a zeroed indicator.',
    equipment: ['Injection moulding machine with a mould', 'Dial indicator on a magnetic base with an adjustable arm'],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Move the injection unit forward so that it contacts the sprue bushing.',
      'Install the indicator: the magnetic base on the machine, the dial indicator in contact with the injection unit.',
      'Clamp the mould under full clamp force and apply full nozzle forward force.',
      'Zero out the indicator.',
      'Run 5 cycles and record the amount of mould deflection during pack and hold.',
    ],
    decision:
      'A mould that flexes under clamp is being packed through a moving wall. Flash that will not tune out, and a hold pressure that behaves inconsistently, are both worth this test before more parameters are changed.',
  },
  {
    slug: 'melt-temperature',
    tab: 'Melt Temp',
    title: 'Melt temperature',
    group: 'development',
    purpose: 'To determine if the actual melt temperature is within target range.',
    target: 'The measured melt sits inside the range the material supplier specifies.',
    targetNote:
      'The workbook measures rather than tests: the barrel setpoints are a request, and this is the delivered answer.',
    produces: 'The highest melt temperature read from the centre of a purged pool.',
    prerequisite: 'At least 30 minutes of cycling, so residence time has contributed to the melt.',
    equipment: ['Fast-acting pyrometer'],
    steps: [
      'Cycle the machine for a minimum of 30 minutes to allow residence time to contribute to the melt.',
      'Stop the machine and quickly retract the injection unit.',
      'Quickly purge the plastic from the barrel. The plastic starts to cool as soon as it hits air; consider purging onto corrugated cardboard rather than a steel surface.',
      'Insert the probe directly into the centre of the melt pool, without pushing it completely through.',
      'Once the reading stops climbing, record the highest melt temperature.',
      'Wipe the probe immediately, before the plastic cools and hardens onto it.',
    ],
    decision:
      'This is the number that has to be written on the process sheet, because it is the one that can be reproduced. Barrel setpoints cannot: two machines at 240\u00b0C can deliver different melts.',
  },
  {
    slug: 'water-flow',
    tab: 'Water Flow',
    title: 'Water flow: laminar or turbulent',
    group: 'development',
    purpose: 'To determine whether the flow within the cooling system yields laminar or turbulent flow.',
    target: 'Turbulent flow. A Reynolds number over 4,000 is generally accepted as turbulent.',
    targetNote:
      '\u201cA Reynolds Number over 4,000 is generally accepted to be turbulent, providing optimum cooling efficiency\u201d \u2014 the workbook\u2019s own note. Its second note is the one people miss: \u201cup to three times the flow rate is needed for 50/50 water/ethylene glycol than water for turbulent flow (Re > 5000)\u201d. A glycol circuit that was fine as water is not fine as glycol.',
    produces:
      'Pipe diameter, coolant temperature and velocity, the kinematic viscosity at that temperature, and the resulting flow regime.',
    prerequisite: 'The coolant temperature and the flow at the channel, measured rather than assumed.',
    equipment: [
      'Device for measuring water temperature, e.g. a surface probe on the water fittings',
      'Water flow meter, e.g. a wheel or float type on the manifold, or a known volume such as a 5-gallon bucket and a stopwatch',
    ],
    steps: [
      'Measure the temperature of the coolant at the water channel and enter it as the Coolant Temperature.',
      'Measure the water flow through that channel and enter it as the Velocity.',
      'Enter the decimal diameter of the water channel.',
      'Select the kinematic viscosity value for the temperature closest to the coolant temperature, from the water column for plain water or the 50/50 water/glycol column for a mix.',
      'Read the resulting flow regime.',
    ],
    formula:
      'Reynolds number Re = velocity \u00d7 diameter / kinematic viscosity, using the viscosity at the measured coolant temperature. Over 4,000 is turbulent; the workbook\u2019s glycol note uses Re > 5,000 because a 50/50 mix needs more flow to get there.',
    decision:
      'A laminar circuit removes roughly half the heat a turbulent one does at the same flow. Before adding chillers or dropping the setpoint, check whether the water is actually moving the way it needs to.',
  },
  {
    slug: 'clamp-force-study',
    tab: 'Clamp Force',
    title: 'Minimum required clamp force',
    group: 'development',
    purpose:
      'To determine the minimum amount of clamp force (tonnage) required to properly clamp a particular injection mould.',
    target: 'The smallest clamp that holds the mould shut, with no flash, at the validated pack pressure.',
    targetNote:
      'The workbook computes a requirement and the press proves it: the calculated figure sizes the booking, and a clamp reduction study on the press finds the floor. The two are different numbers and both are needed. On the tonnage factor itself the sheet is explicit: \u201cit can be obtained from the material supplier or from existing production criteria (calculated average cavity pressure)\u201d.',
    produces:
      'Total projected area, the tonnage factor for the material, and the minimum required clamp force.',
    prerequisite:
      'Platen and mould deflection recorded, so a clamp that is not reaching the mould is not mistaken for a mould that needs more.',
    equipment: [
      'Injection mould',
      'Tonnage factor (e.g. 3 ton/in\u00b2) for the material being moulded',
      'Ruler or calipers',
    ],
    steps: [
      'Sketch the part(s) and runner(s), if cold runners are present, in the sketch area.',
      'Label the relevant dimensions.',
      'Calculate part and runner areas. For multi-cavity moulds: area of one part, minus holes, cut-outs and shut-offs, times the number of like parts.',
      'For family moulds, repeat that for each part with a different shape.',
      'For cold runners: area of one runner section \u00d7 the number of sections with the same shape, repeated per differently shaped section.',
      'Add the \u201cArea\u201d column to get the total projected area.',
      'Multiply the total projected area by the tonnage factor to get the minimum required clamp force.',
    ],
    formula:
      'Minimum required clamp force = total projected area \u00d7 tonnage factor (\u00d7 safety margin, if the sheet applies one).',
    decision:
      'Book the smallest press that covers the requirement, then prove it on that press with a clamp reduction study. The calculation says what to book, not what the process will tolerate.',
  },
  {
    slug: 'fill-flow-study',
    tab: 'Fill Flow',
    title: 'Fill flow study',
    group: 'development',
    purpose: 'To determine a volumetric flow rate that produces quality parts on all target machines.',
    target:
      'A flow rate inside the window where every target machine produces a quality part.',
    targetNote:
      'The answer is a range that spans machines, not one machine\u2019s best number \u2014 which is the whole point of the study being run on the set.',
    produces:
      'A Table of Target Machines (machine name, screw diameter, maximum linear speed, maximum volumetric flow rate, maximum system pressure, intensification ratio, maximum specific pressure), then ten speeds with transfer pressure, fill time and part quality, then the min/max volumetric flow rate that produced quality.',
    formula:
      'Volumetric flow rate = linear fill speed \u00d7 screw area, or = percent of maximum linear speed \u00d7 maximum linear speed \u00d7 screw area. Screw area = diameter\u00b2 \u00d7 0.7854. Maximum specific pressure = intensification ratio \u00d7 maximum hydraulic pressure.',
    prerequisite:
      'Speed linearity known on every target machine, so a flow rate quoted in volumetric terms means the same thing on each.',
    equipment: ['Injection moulding machine with closed-loop, first-stage injection'],
    steps: [
      'Record data for this machine and the other target machines that run this mould.',
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process with decompression.',
      'Turn off pack and hold (pressure and time).',
      'Select and record 10 speeds from fast to slow. Depending on how the machine measures speed, record volumetric flow rate, linear fill speed or percent of maximum speed.',
      'Starting with the fastest, produce fill-only short shots. Record transfer pressure, fill time and part quality observations.',
      'For each additional speed, adjust shot size and/or V\u2192P transfer position to keep the fill-only part size approximately the same before recording.',
      'After all 10 speeds, record the minimum and maximum volumetric flow rates that produced quality parts.',
      'Using that range with the cavity balance and machine limitation data, select and record an appropriate flow rate.',
    ],
    decision:
      'The selected flow rate is what goes on the process sheet, and it has to be expressible on every machine that runs the mould \u2014 which is why the study is run across the set rather than on one press.',
  },
  {
    slug: 'in-mould-rheology',
    tab: 'Flow Study - In Mould Rheology',
    title: 'In-mould rheology',
    group: 'development',
    purpose:
      'To determine the optimum set injection speed required to fill the parts and the resulting injection time.',
    target: 'The injection time at the point the curve flattens \u2014 maximum flow at minimum shear.',
    targetNote:
      'The workbook gives four reading rules rather than a number: the curve flattens (maximum flow through the gate at minimum shear); injection time stops falling while peak pressure keeps climbing with more speed; or visual issues appear such as flash and burn marks.',
    produces:
      'Injection time and peak injection pressure across a speed sweep, with a shot weight and a visual note per step.',
    prerequisite: 'A fill level of 95\u201398%, so the mould is filling rather than being starved.',
    equipment: ['Injection moulding machine with closed-loop, first-stage injection'],
    steps: [
      'Set an injection speed which will be the maximum for the test.',
      'Set the fill level to achieve 95\u201398% fill.',
      'Record the injection time and peak injection pressure.',
      'Weigh and record a shot weight, parts only.',
      'Visually inspect the parts, recording any quality issues.',
      'Decrease the injection speed in even increments and repeat.',
      'Select the optimum injection time and required speed from the curve.',
    ],
    formula:
      'No equation. The result is read from the plot of injection time and peak pressure against speed.',
    decision:
      'This is the speed the process sheet is written around. Beyond the flat point, more speed buys no shorter fill and costs shear and flash.',
  },
  {
    slug: 'pressure-drop',
    tab: 'Dyn Pressure Loss',
    title: 'Dynamic pressure loss',
    group: 'development',
    purpose: 'To determine the amount of pressure lost as the material fills the mould.',
    target: 'A known loss from nozzle to cavity, recorded and comparable shot to shot.',
    targetNote:
      'The workbook builds four readings down the flow path rather than one figure, because the loss through the runner is a different problem from the loss through the gate.',
    produces:
      'Peak V\u2192P pressure for an air shot, for sprue and runners only, for just inside the gate, and for the fill-only short shot.',
    prerequisite: 'A properly sized fill-only short shot, with its shot size recorded.',
    equipment: ['Injection moulding machine with a mould', 'Purge plate'],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Confirm the process is producing a properly sized fill-only short shot, and record the shot size.',
      'Retract the injection unit.',
      'Turn off pack and hold (pressure and time).',
      'Air shot: discharge a fill-only short shot into the air, or into the purge plate if the machine cannot shoot into air. Record the peak V\u2192P pressure and save the shot.',
      'Return the injection unit to the injection forward position.',
      'Sprue and runners: adjust the shot size to fill only the sprue and runners. Record the peak V\u2192P pressure and save the shot.',
      'Through the gates: adjust the shot size to fill just inside the gates. Record the peak V\u2192P pressure and save the shot.',
      'Fill-only short shot: restore the recorded shot size. Record the peak V\u2192P pressure and save the shot.',
    ],
    formula:
      'Loss at each stage = the peak V\u2192P pressure at that stage minus the previous stage\u2019s reading, working down the flow path.',
    decision:
      'A large loss across the runner says the feed system is the restriction; a large loss across the gate says the gate is. Those two point at different pieces of steel, so the split is the whole value of the test.',
  },
  {
    slug: 'hold-time-study',
    tab: 'Hold Time',
    title: 'Gate seal and hold time',
    group: 'development',
    purpose: 'To determine adequate second-stage time.',
    target: 'The gate seal time. Suggested hold time is gate seal plus one second.',
    targetNote:
      '\u201cIf gate seal is desirable, suggested Optimal Hold Time is one second longer than the Gate Seal Time.\u201d The qualifier matters: a deliberately unsealed gate is a legitimate choice, and this study is how you know which one you have.',
    produces:
      'Part weight against second-stage time, the percent change between consecutive shots, and a \u201cgate sealed between\u201d shot number \u2014 the sheet reports the seal as falling between two shots rather than at one.',
    prerequisite: 'Parts weighed without gates or runners.',
    equipment: [
      'Injection moulding machine with closed-loop, first-stage injection',
      'Part weighing scale accurate within 1% of total part weight',
    ],
    steps: [
      'Set up the machine to run a standard DECOUPLED MOLDING\u00ae II process.',
      'Begin with little or no second-stage (pack and hold) time.',
      'Produce a shot and record part weight for all cavities, excluding gates and runners, and the second-stage time.',
      'Repeat by incrementally increasing second-stage time.',
      'Stop once the part weight has stabilised for at least 2 consecutive shots.',
      'Plot the data (optional).',
      'Identify the time when the part weight stops increasing \u2014 the gate seal time.',
      'Set the optimal hold time: one second longer than gate seal if gate seal is desirable.',
    ],
    decision:
      'Hold time is a finding, not a preference. Too short and the part keeps changing after the mould opens; too long and cycle time is being given away for nothing.',
  },
  {
    slug: 'cooling-optimisation',
    tab: 'Cooling Optimization',
    title: 'Cooling optimisation',
    group: 'development',
    purpose: 'To determine optimal cooling time.',
    target: 'The hottest section of the part at ejection inside the target range for that material and tolerance.',
    targetNote:
      'The workbook measures the hottest, or least cooled, section \u2014 not an average. The average part is always cooler than the part\u2019s worst spot, and the worst spot is what warps. The target range is not left to the supplier here: the sheet carries its own table of part temperature at ejection for 30 polymers, each in high, medium and low tolerance bands. Read it with care \u2014 the columns are labelled \u00b0C but the magnitudes are Fahrenheit (ABS is listed at 95\u2013194, which as Celsius would be above its melt). The numbers are in the reference table below this module, with that warning attached.',
    produces:
      'Part temperature at ejection against cooling time, the optimised temperature, and the optimised cooling time.',
    prerequisite: 'The machine running in full-automatic mode, so the cycle is the cycle.',
    equipment: ['Injection moulding machine with a mould', 'Pyrometer or thermal imaging device'],
    steps: [
      'Set up the machine to produce parts while operating in full-automatic mode.',
      'Record the part temperature at ejection target range, minimum and maximum.',
      'Measure the hottest, or least cooled, section of the part, and record this as the original part temperature at ejection.',
      'Record the original cooling time.',
      'Increase or decrease the cooling time until the measured temperature in the hottest section is inside the target range.',
      'Measure the part to confirm dimensions meet specification.',
      'Record the optimised part temperature at ejection and the optimised cooling time.',
    ],
    decision:
      'Cooling is usually the largest part of the cycle, so this is where cycle time is won or lost \u2014 but the stopping condition is the hottest section reaching temperature and the part making dimension, not the shortest clock time.',
  },
];

/** The five in the workbook's Machine Validation column (`START!C4`). */
export const VALIDATION_STUDIES: readonly Study[] = ALL_STUDIES.filter(
  (entry) => entry.group === 'validation',
);

/** The nine under Process Development (`START!F4`), plus In-Mould Rheology. */
export const DEVELOPMENT_STUDIES: readonly Study[] = ALL_STUDIES.filter(
  (entry) => entry.group === 'development',
);

/** Look a study up by lesson slug. */
export function studyFor(slug: string): Study | null {
  return ALL_STUDIES.find((entry) => entry.slug === slug) ?? null;
}

/** The studies in one group, for the module page's two columns. */
export function studiesIn(group: StudyGroup): readonly Study[] {
  return ALL_STUDIES.filter((entry) => entry.group === group);
}

/**
 * The pass criteria as a table, for the reference section and the quiz.
 *
 * Only the studies that state a numeric criterion appear here. Platen and mould
 * deflection, melt temperature and clamp force have no workbook figure \u2014 they
 * are recorded readings \u2014 and inventing a number for them would be the exact
 * fault this module teaches people to avoid.
 */
export const PASS_CRITERIA: readonly { study: string; criterion: string; tab: string }[] = [
  { study: 'Check ring repeatability', criterion: 'Variation \u2264 3%', tab: 'Dyn Check Ring' },
  { study: 'Dynamic cavity imbalance', criterion: 'Variation < 6.00%', tab: 'Cavity Imbalance' },
  { study: 'Load sensitivity', criterion: 'Change \u2264 \u00b15.00% imperial, \u00b17.25% metric', tab: 'Load Sensitivity' },
  { study: 'Pressure response', criterion: '\u2264 0.20', tab: 'Pressure Response' },
  { study: 'Injection speed linearity', criterion: 'Delivered speed tracks the setpoint in a line', tab: 'Inj. Speed Linearity' },
  { study: 'Water flow', criterion: 'Turbulent, not laminar', tab: 'Water Flow' },
  { study: 'Gate seal', criterion: 'Hold time = gate seal + 1 s', tab: 'Hold Time' },
];

/* ============================================================ the sign-off */

/**
 * The DECOUPLED MOLDING® II Process Development Check Sheet (`D2` tab).
 *
 * ── Why this is not "one more study" ────────────────────────────────────
 * The fifteen studies are instruments. This sheet is the grade. Its own header
 * calls it "Master Molder I", it totals `AP59 = 20` points, and every line is a
 * judgement a trainer signs. Without it the course teaches fifteen procedures
 * and never says what a finished process looks like.
 *
 * ── What is transcribed and what is repaired ────────────────────────────
 * The criterion, the tolerance and the point value are the workbook's. Three
 * words are corrected because they are typos, not terminology: "Funcioning" →
 * functioning, "busines card" → business card, "Cusion" → cushion. Nothing else
 * is changed, and the tolerances are quoted exactly as the cells print them.
 */
export type CheckPoint = {
  /** The workbook's criterion, in its own words. */
  readonly criterion: string;
  /** What satisfies it, including the tolerance the sheet states. */
  readonly requirement: string;
  /** The single reading or record the sheet asks for. */
  readonly evidence: string;
  /** `AP` column, as printed. */
  readonly points: number;
};

export interface CheckSection {
  readonly title: string;
  /** Why this block is graded as a block, in the sheet's own framing. */
  readonly note: string;
  readonly items: readonly CheckPoint[];
}

export const CHECK_SHEET: readonly CheckSection[] = [
  {
    title: 'Process settings',
    note: 'Twelve of the twenty points. Each one is a setting that has a number attached and a tolerance you can fail.',
    items: [
      {
        criterion: 'Barrel temperature settings and melt temperature to \u00b110\u00b0',
        requirement: 'Every zone setting recorded, and the measured melt within 10\u00b0 of the target melt range.',
        evidence: 'Zone 1\u2013nozzle settings, target melt range, actual melt temperature.',
        points: 0.5,
      },
      {
        criterion: 'Mould temperature settings to \u00b110\u00b0',
        requirement: 'Target mould temperature range stated, and both sides measured inside 10\u00b0 of it.',
        evidence: 'Target range, A-side and B-side mould temperature.',
        points: 0.5,
      },
      {
        criterion: 'Appropriate first-stage back-up setting (injection high pressure limit)',
        requirement:
          'The high-pressure limit is set above the specific pressure at transfer, so the limit protects the tool without limiting the fill. The sheet records the specific pressure at transfer (or peak injection pressure).',
        evidence: 'Specific pressure at transfer, first-stage backup pressure setting.',
        points: 2,
      },
      {
        criterion: 'Screw RPM set so recovery is complete 1\u20132 seconds before mould open',
        requirement: 'Recovery finishes with 1\u20132 s of cycle left. Finishing early wastes cycle time; finishing late means the next shot starts from an incomplete recovery.',
        evidence: 'Screw RPM, recovery time, cycle time.',
        points: 1,
      },
      {
        criterion: 'Cushion is 5\u201310% of shot size',
        requirement: 'Cushion size \u00f7 shot size (shot size without decompression) lands between 0.05 and 0.10.',
        evidence: 'Cushion size, shot size without decompression, the ratio.',
        points: 2,
      },
      {
        criterion: 'Cycle time to \u00b10.5 seconds',
        requirement: 'Target cycle time stated and the actual cycle within half a second of it, shot after shot.',
        evidence: 'Cycle time target, actual, and the difference.',
        points: 2,
      },
      {
        criterion: 'Mould protect functioning properly',
        requirement: 'Mould protect stops the press on a single business card. Not on two, not on none.',
        evidence: 'A mould protect test, performed and recorded.',
        points: 1,
      },
      {
        criterion: 'V\u2192P transfer position achieves 95\u201399% fill-only weight',
        requirement:
          'The part at transfer weighs 95\u201399% of a 100% visually filled but unpacked part. Below 95% the process is short-shot dependent; above 99% there is no fill margin left.',
        evidence: 'Weight of fill-only at V\u2192P transfer, weight of 100% visually filled unpacked part, and the percentage.',
        points: 2,
      },
      {
        criterion: 'Proper hold pressure \u2014 no screw bounce',
        requirement: 'Hold pressure low enough that the screw does not bounce at the end of hold, and high enough that the part is packed.',
        evidence: 'A hold pressure and a cushion trace showing no bounce.',
        points: 1,
      },
    ],
  },
  {
    title: 'Process documentation',
    note: 'Five points, one per document. The sheet asks you to explain purpose and interpret results, not to hand in a filled file.',
    items: [
      {
        criterion: 'Process set-up sheet',
        requirement: 'A sheet a second engineer could run the job from, carrying conditions rather than only setpoints.',
        evidence: 'The process set-up sheet.',
        points: 1,
      },
      {
        criterion: 'Clamp force (tonnage) calculation',
        requirement: 'Total projected area, the tonnage factor and its source, and the minimum required clamp force.',
        evidence: 'The calculation, and the press it booked.',
        points: 1,
      },
      {
        criterion: 'Fill flow study',
        requirement: 'A volumetric flow rate at which every target machine produces a quality part.',
        evidence: 'The sweep and the selected flow rate.',
        points: 1,
      },
      {
        criterion: 'Dynamic cavity imbalance study',
        requirement: 'Every cavity weighed at fast, medium and slow speed, with the imbalance inside 6%.',
        evidence: 'Per-cavity weights and the variation at each speed.',
        points: 1,
      },
      {
        criterion: 'Hold time (gate seal) study',
        requirement: 'Gate seal time identified from a weight plateau, and the hold time chosen against it.',
        evidence: 'Part weight against second-stage time, and the gate seal shot.',
        points: 1,
      },
    ],
  },
  {
    title: 'Machine performance tests',
    note: 'Three points. These are the validation studies that decide whether the other twelve points are measurable at all.',
    items: [
      {
        criterion: 'Injection speed linearity study',
        requirement: 'Set speed against actual fill time across ten shots, and the linear range stated.',
        evidence: 'The ten shots and the plotted line.',
        points: 1,
      },
      {
        criterion: 'Load sensitivity study',
        requirement: 'In-mould and open shot compared at the same speed, inside the unit-correct tolerance.',
        evidence: 'Both pressure and fill-time pairs, and the percent change.',
        points: 1,
      },
      {
        criterion: 'Dynamic check ring repeatability study',
        requirement: 'Ten fill-only short shots with variation of 3% or less.',
        evidence: 'The ten weights and the calculated variation.',
        points: 1,
      },
    ],
  },
];

/** The sheet's own total, so the page can check the parts add up. */
export const CHECK_SHEET_TOTAL = CHECK_SHEET.reduce(
  (sum, section) => sum + section.items.reduce((inner, item) => inner + item.points, 0),
  0,
);

/* ========================================================== screw speed */

/**
 * One row of the `Screw Speed` reference tab.
 *
 * ── Why the surface speed matters more than the RPM ─────────────────────
 * The sheet gives every material a lower, optimum and maximum *screw surface
 * speed* in mm/s, and then converts that to RPM for nine screw diameters. The
 * surface speed is the material property — how much shear the polymer will take
 * at the barrel wall. The RPM is only what that means on a particular screw.
 *
 * That is why the same job on a 22 mm screw and a 44 mm screw has different RPM
 * for the same material and the same result, and why copying RPM between presses
 * with different screw diameters is a change to the process, not a copy of it.
 */
export interface ScrewSpeedRow {
  readonly material: string;
  /** Drying, as the sheet states it. "N/A" where it states that. */
  readonly drying: string;
  /** Screw surface speed, mm/s: `D`, `E`, `F`. */
  readonly lower: number;
  readonly optimum: number;
  readonly maximum: number;
}

/**
 * The reference rows, transcribed.
 *
 * ── The warning belongs with the numbers ────────────────────────────────
 * The tab's own last line is "This table is for reference only. Always check
 * against material supplier technical data sheets and processing guides for
 * exact grade specific information." Printing the table without that sentence
 * would turn a prompt into an instruction.
 */
export const SCREW_SPEEDS: readonly ScrewSpeedRow[] = [
  { material: 'ABS', drying: '4 hrs at 80 °C', lower: 450, optimum: 550, maximum: 650 },
  { material: 'ASA', drying: '2–4 hrs at 85 °C', lower: 500, optimum: 600, maximum: 650 },
  { material: 'BDS', drying: '1–1.5 hrs at 60 °C', lower: 600, optimum: 700, maximum: 750 },
  { material: 'EVA', drying: '8 hrs at 55 °C', lower: 400, optimum: 500, maximum: 550 },
  { material: 'GPPS', drying: 'N/A', lower: 700, optimum: 800, maximum: 950 },
  { material: 'HDPE', drying: 'N/A', lower: 650, optimum: 750, maximum: 800 },
  { material: 'HIPS', drying: '3–4 hrs at 70 °C', lower: 750, optimum: 850, maximum: 900 },
  { material: 'HIPS F/C', drying: '3–4 hrs at 70 °C', lower: 850, optimum: 950, maximum: 1000 },
  { material: 'LDPE', drying: 'N/A', lower: 600, optimum: 700, maximum: 750 },
  { material: 'LLDPE', drying: 'N/A', lower: 600, optimum: 700, maximum: 750 },
  { material: 'Nylon 11', drying: '2–4 hrs at 80 °C', lower: 300, optimum: 400, maximum: 500 },
  { material: 'Nylon 6', drying: '2–4 hrs at 80 °C', lower: 300, optimum: 400, maximum: 500 },
  { material: 'Nylon 66', drying: '2–4 hrs at 80 °C', lower: 300, optimum: 400, maximum: 500 },
  { material: 'PBT', drying: '3–5 hrs at 120 °C', lower: 250, optimum: 300, maximum: 350 },
  { material: 'PC', drying: '4 hrs at 120 °C', lower: 300, optimum: 400, maximum: 500 },
  { material: 'PC/ABS', drying: '2–4 hrs at 110 °C', lower: 350, optimum: 450, maximum: 550 },
  { material: 'PEEK', drying: '3 hrs at 150 °C', lower: 250, optimum: 300, maximum: 400 },
  { material: 'PEI', drying: '4 hrs at 150 °C', lower: 300, optimum: 400, maximum: 500 },
  { material: 'PETP', drying: '2–4 hrs at 135 °C', lower: 150, optimum: 200, maximum: 250 },
  { material: 'PES', drying: '3–4 hrs at 135 °C', lower: 150, optimum: 200, maximum: 250 },
  { material: 'PETB', drying: '2–4 hrs at 150 °C', lower: 250, optimum: 300, maximum: 400 },
  { material: 'PMMA', drying: '2–4 hrs at 75 °C', lower: 250, optimum: 350, maximum: 400 },
  { material: 'POM (CO)', drying: '2–4 hrs at 110 °C', lower: 150, optimum: 300, maximum: 450 },
  { material: 'POM (HO)', drying: '2–4 hrs at 110 °C', lower: 100, optimum: 200, maximum: 300 },
  { material: 'PP', drying: 'N/A', lower: 650, optimum: 750, maximum: 800 },
  { material: 'PPEPDM', drying: '2–4 hrs at 70 °C', lower: 450, optimum: 550, maximum: 650 },
  { material: 'PPO-M', drying: '2 hrs at 100 °C', lower: 300, optimum: 400, maximum: 500 },
  { material: 'PPS', drying: '3–6 hrs at 150 °C', lower: 150, optimum: 200, maximum: 300 },
  { material: 'PPVC', drying: '2 hrs at 65 °C', lower: 125, optimum: 150, maximum: 250 },
  { material: 'PSU', drying: '3–4 hrs at 135 °C', lower: 125, optimum: 150, maximum: 200 },
  { material: 'SAN', drying: '3–4 hrs at 70 °C', lower: 300, optimum: 400, maximum: 450 },
  { material: 'UPVC', drying: 'N/A', lower: 125, optimum: 150, maximum: 200 },
] as const;

/** The sheet's own warning, verbatim apart from its two typos. */
export const SCREW_SPEED_WARNING =
  'This table is for reference only. Always check against material supplier technical data sheets and processing guides for exact grade specific information.';

/** The screw diameters the RPM columns are built for, mm. */
export const SCREW_DIAMETERS = [18, 22, 25, 28, 30, 32, 35, 44, 55] as const;

/**
 * RPM from a screw surface speed.
 *
 *     RPM = surface speed (mm/s) \u00f7 (0.0524 \u00d7 diameter (mm))
 *
 * `0.0524` is \u03c0/60 written to four figures, so the expression is surface speed
 * divided by the circumference, converted from per-second to per-minute:
 *
 *     550 mm/s \u00f7 (\u03c0 \u00d7 18 mm) \u00d7 60 = 583 rpm
 *
 * The sheet's own cells are `=E5/18/0.0524` and so on, one per diameter column.
 */
export function rpmFor(surfaceSpeedMmS: number, diameterMm: number): number {
  if (diameterMm <= 0) return 0;
  return surfaceSpeedMmS / diameterMm / 0.0524;
}

/* ======================================================= cooling targets */

/**
 * Part temperature at ejection, per the `Cooling Optimization` tab.
 *
 * ── The unit warning is the point ───────────────────────────────────────
 * The sheet labels these columns `\u00b0C`. The magnitudes are Fahrenheit: it lists
 * ABS at 95\u2013194, and ABS cannot be ejected above its own melt. Read as \u00b0F the
 * same numbers are 35\u201390 \u00b0C, which is what an ABS part is actually ejected
 * at. So the table is filed here with `unitAsPrinted` and `unitSuspect` rather
 * than silently converted: converting would be inventing, and printing the
 * label as fact would be teaching a number that cannot be right.
 *
 * ── Why it is worth carrying anyway ─────────────────────────────────────
 * Even with the unit in doubt, the *structure* is the lesson: three tolerance
 * bands per polymer, and a high-tolerance part pulled colder than a low-tolerance
 * one. That relationship is correct in either unit.
 */
export interface CoolingTarget {
  readonly material: string;
  /** Min/max for each tolerance band, as printed. */
  readonly high: readonly [number, number];
  readonly medium: readonly [number, number];
  readonly low: readonly [number, number];
}

export const COOLING_TARGETS: readonly CoolingTarget[] = [
  { material: 'ABS', high: [95, 131], medium: [131, 176], low: [176, 194] },
  { material: 'CA', high: [95, 122], medium: [122, 149], low: [149, 176] },
  { material: 'CAB', high: [86, 113], medium: [113, 140], low: [140, 167] },
  { material: 'CP', high: [86, 104], medium: [104, 131], low: [131, 158] },
  { material: 'ETFE', high: [284, 302], medium: [302, 320], low: [320, 356] },
  { material: 'FEP', high: [320, 356], medium: [356, 392], low: [392, 428] },
  { material: 'LCP', high: [140, 212], medium: [212, 284], low: [284, 356] },
  { material: 'PA 11', high: [140, 176], medium: [176, 220], low: [220, 266] },
  { material: 'PA 12', high: [104, 140], medium: [140, 176], low: [176, 212] },
  { material: 'PA 6', high: [122, 158], medium: [158, 194], low: [194, 230] },
  { material: 'PA 6.10', high: [104, 131], medium: [131, 158], low: [158, 185] },
  { material: 'PA 6.6', high: [167, 194], medium: [194, 248], low: [248, 302] },
  { material: 'PAEK', high: [248, 293], medium: [293, 320], low: [320, 356] },
  { material: 'PAI', high: [392, 428], medium: [428, 446], low: [446, 464] },
  { material: 'PAR', high: [248, 284], medium: [284, 320], low: [320, 366] },
  { material: 'PBT', high: [140, 167], medium: [167, 194], low: [194, 248] },
  { material: 'PC', high: [140, 185], medium: [185, 230], low: [230, 266] },
  { material: 'PC/ABS', high: [95, 131], medium: [131, 176], low: [176, 194] },
  { material: 'PE Rigid', high: [104, 122], medium: [122, 140], low: [140, 167] },
  { material: 'PE Soft', high: [86, 104], medium: [104, 122], low: [122, 149] },
  { material: 'PEI', high: [275, 302], medium: [302, 338], low: [338, 374] },
  { material: 'PES', high: [266, 294], medium: [294, 330], low: [330, 374] },
  { material: 'PET', high: [167, 203], medium: [203, 248], low: [248, 302] },
  { material: 'PMMA', high: [122, 158], medium: [158, 194], low: [194, 230] },
  { material: 'POM', high: [140, 176], medium: [176, 212], low: [212, 266] },
  { material: 'PP', high: [113, 131], medium: [131, 149], low: [149, 176] },
  { material: 'PPE mod', high: [149, 176], medium: [176, 203], low: [203, 230] },
  { material: 'PPS', high: [248, 293], medium: [293, 338], low: [338, 374] },
  { material: 'PS', high: [68, 95], medium: [95, 113], low: [113, 140] },
  { material: 'PSU', high: [212, 266], medium: [266, 320], low: [320, 374] },
];

/** How the sheet labels the unit, and that it disagrees with its own numbers. */
export const COOLING_TARGET_UNIT = {
  asPrinted: '\u00b0C',
  suspect: true,
  note:
    'The sheet labels these columns \u00b0C, but ABS at 95\u2013194 cannot be a Celsius ejection temperature \u2014 that is above its melt. Read as Fahrenheit the same figures are 35\u201390 \u00b0C, which is what ABS is ejected at. Confirm the unit with the trainer before writing a target on a process sheet.',
} as const;
