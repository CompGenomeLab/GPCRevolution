'use client';

import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import * as d3 from 'd3';
import { Download } from 'lucide-react';
import { isBackgroundFamily } from '@/lib/superfamilyBackground';
import HoverTooltip from '@/components/HoverTooltip';
import ResetColorsButton from '@/components/logo/ResetColorsButton';
import ResidueColorPickers from '@/components/logo/ResidueColorPickers';
import useHoverTooltip from '@/hooks/useHoverTooltip';
import useIsDark from '@/hooks/useIsDark';
import useResidueColors from '@/hooks/useResidueColors';
import { saveAxisAndChart } from '@/lib/download';
import { drawLetterStack } from '@/lib/logo/draw';
import { loadGlyphs } from '@/lib/logo/glyphs';
import type { LogoColumn } from '@/lib/logo/information';

interface PositionLogoData extends LogoColumn {
  position: number;
  msaColumn: number; // Original MSA column position (0-based)
  gpcrdb?: string; // GPCRdb numbering for class-wide alignments
  reference?: string; // e.g. 'HRH2_HUMAN (P25021) R116', for the hover text
  // Consensus mapping: share of the family's representatives agreeing on this column
  confidence?: number;
  votes?: number;
  nReps?: number;
  masked?: boolean; // below the minimum mapping confidence: drawn under a grey box
}

interface ReceptorLogoData {
  receptorName: string;
  logoData: PositionLogoData[];
}

interface MappingPositionData {
  residueCounts?: Record<string, number>;
  totalSequences?: number;
  informationContent?: number;
  letterHeights?: Record<string, number>;
  gpcrdb?: string;
  refResidue?: number;
  refAA?: string;
  // Consensus mapping (step11 consensus_logo_mappings.py): votes for this family column among
  // the representatives with a residue here or there (confidence), and nReps with a residue here
  confidence?: number;
  votes?: number;
  nReps?: number;
}

interface FamilyMappingData {
  familyKey?: string;
  // The family's reference sequence: its human GPCRdb reference where it has one,
  // T184C_HUMAN for SLT_TRNS, and its logo anchor otherwise.
  reference?: { accession?: string; entry?: string | null };
  positions?: Array<MappingPositionData | null>;
}

interface Props {
  /** List of FASTA file base names (without extension) */
  fastaNames: string[];
  /** Optional function to get display name for a file (for UI elements) */
  getDisplayName?: (fileName: string) => string;
  /** Optional function to get display name for plot labels (shorter form) */
  getPlotDisplayName?: (fileName: string) => string;
  /** Optional external filter of positions (0-based supRep columns). If provided, only these positions will be visualized. */
  filteredPositions?: number[] | null;
  /** Notify parent when alignment selection changes (file base names). */
  onSelectedAlignmentsChange?: (selected: string[]) => void;
  /** Optional external control of selected alignments */
  selectedAlignmentsExternal?: string[];
  /** Optional external control of showReferenceRows */
  showReferenceRowsExternal?: boolean;
  /** Optional external control of showProteinRegions */
  showProteinRegionsExternal?: boolean;
  /** Optional external control of which family's GPCRdb row drives protein region blocks */
  regionSourceAlignmentExternal?: string | null;
  /** Optional external control of row height */
  rowHeightExternal?: number;
  /** Optional external control of min conservation threshold */
  minConservationThresholdExternal?: number;
  /** Optional external control of min families count */
  minFamiliesCountExternal?: number;
  /** public folder holding the mapping JSONs of the chosen superfamily alignment */
  mappingsDir?: string;
  /** Family positions with a lower mapping confidence are covered by a grey box */
  minMappingConfidence?: number;
  /** Bar row above the logos: mean mapping confidence of the shown families per column */
  showConfidenceBars?: boolean;
}

// Class to representative sequence mapping
// Representative mapping retained in case of future use
// const classToRepresentative: Record<string, string> = {
//   'ClassA': 'HRH2',
//   'ClassB1': 'PTH1R',
//   'ClassB2': 'AGRL3', 
//   'ClassC': 'CASR',
//   'ClassF': 'FZD7',
//   'ClassT': 'T2R39',
//   'ClassOlf': 'O52I2',
//   'GP157': 'GP157',
//   'GP143': 'GP143'
// };

// Map family selection IDs to precomputed mapping JSON keys.
const fileBaseToFamily: Record<string, string> = {
  'classA_genes_filtered_db_FAMSA.ref_trimmed': 'classA',
  'classB1_genes_filtered_db_FAMSA.ref_trimmed': 'classB1',
  'classB2_genes_filtered_db_FAMSA.ref_trimmed': 'classB2',
  'classC_genes_filtered_db_FAMSA.ref_trimmed': 'classC',
  'classF_genes_filtered_db_FAMSA.ref_trimmed': 'classF',
  'FSLB_genes_filtered_db_FAMSA.ref_trimmed': 'FSLB',
  'classT_genes_filtered_db_FAMSA.ref_trimmed': 'classT',
  'Olfactory_genes_filtered_db_FAMSA.ref_trimmed': 'Olfactory',
  'GPR1_genes_filtered_db_FAMSA.ref_trimmed': 'GPR1',
  'GP143_genes_filtered_db_FAMSA.ref_trimmed': 'GP143',
  'GP157_genes_filtered_db_FAMSA.ref_trimmed': 'GP157',
  'cAMP_genes_filtered_db_FAMSA.ref_trimmed': 'cAMP',
  'STE2_genes_filtered_db_FAMSA.ref_trimmed': 'STE2',
  'STE3_genes_filtered_db_FAMSA.ref_trimmed': 'STE3',
  'TM116_genes_filtered_db_FAMSA.ref_trimmed': 'TM116',
  'Vomeronasal1_genes_filtered_db_FAMSA.ref_trimmed': 'Vomeronasal1',
  'Vomeronasal2_genes_filtered_db_FAMSA.ref_trimmed': 'Vomeronasal2',
  'Mth_genes_filtered_db_FAMSA.ref_trimmed': 'Mth',
  'Nematode_genes_filtered_db_FAMSA.ref_trimmed': 'Nematode',
  'SLT_TRNS_genes_filtered_db_FAMSA.ref_trimmed': 'SLT_TRNS'
};

// Kingdom rows: a family row can be expanded into its Animals, Fungi and Plants members,
// each from the family's own alignment and anchor (mapping JSON '<family>_<Kingdom>').
// They are display rows only and never enter a cross-family calculation.
const KINGDOM_ROW_SEPARATOR = '::';
const kingdomRowName = (alignmentName: string, kingdom: string) => `${alignmentName}${KINGDOM_ROW_SEPARATOR}${kingdom}`;
const splitKingdomRow = (rowName: string): { parent: string; kingdom: string | null } => {
  const i = rowName.indexOf(KINGDOM_ROW_SEPARATOR);
  return i < 0
    ? { parent: rowName, kingdom: null }
    : { parent: rowName.slice(0, i), kingdom: rowName.slice(i + KINGDOM_ROW_SEPARATOR.length) };
};

const SuperfamilyLogo: React.FC<Props> = ({ fastaNames, getDisplayName, getPlotDisplayName, filteredPositions, onSelectedAlignmentsChange, selectedAlignmentsExternal, showReferenceRowsExternal, showProteinRegionsExternal, regionSourceAlignmentExternal, rowHeightExternal, minConservationThresholdExternal, minFamiliesCountExternal, mappingsDir = 'superfamily_logo_mappings', minMappingConfidence = 0, showConfidenceBars = false }) => {
  const yAxisContainerRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [mappingsLoaded, setMappingsLoaded] = useState(false);
  const [mappingData, setMappingData] = useState<Record<string, FamilyMappingData>>({});
  
  // State for selected alignments (maintains order of selection)
  const [selectedAlignments, setSelectedAlignments] = useState<string[]>([]);
  
  // Sync with external selected alignments when provided
  useEffect(() => {
    if (selectedAlignmentsExternal !== undefined) {
      setSelectedAlignments(selectedAlignmentsExternal);
    }
  }, [selectedAlignmentsExternal]);
  
  // State for row height control
  const [rowHeight, setRowHeight] = useState(30);
  
  // Sync with external row height when provided
  useEffect(() => {
    if (rowHeightExternal !== undefined) {
      setRowHeight(rowHeightExternal);
    }
  }, [rowHeightExternal]);
  
  // New conservation filtering controls
  const [minConservationThreshold, setMinConservationThreshold] = useState(0);
  const [minFamiliesCount, setMinFamiliesCount] = useState(0);
  
  // Sync with external conservation thresholds when provided
  useEffect(() => {
    if (minConservationThresholdExternal !== undefined) {
      setMinConservationThreshold(minConservationThresholdExternal);
    }
  }, [minConservationThresholdExternal]);
  
  useEffect(() => {
    if (minFamiliesCountExternal !== undefined) {
      setMinFamiliesCount(minFamiliesCountExternal);
    }
  }, [minFamiliesCountExternal]);

  // Width of the fixed column with the row and lineage names, set when the chart is drawn.
  const [labelColumnWidth, setLabelColumnWidth] = useState(172);

  // Define receptor groupings
  const receptorGroups = useMemo<{ name: string; lines?: string[]; members: string[] }[]>(() => [
    {
      name: 'Rhodopsin-related',
      members: [
        'classA_genes_filtered_db_FAMSA.ref_trimmed',
        'Olfactory_genes_filtered_db_FAMSA.ref_trimmed',
        'classT_genes_filtered_db_FAMSA.ref_trimmed',
        'Vomeronasal1_genes_filtered_db_FAMSA.ref_trimmed',
        'Nematode_genes_filtered_db_FAMSA.ref_trimmed'
      ]
    },
    {
      name: 'cAMP-related',
      members: [
        'GPR1_genes_filtered_db_FAMSA.ref_trimmed',
        'cAMP_genes_filtered_db_FAMSA.ref_trimmed',
        'classF_genes_filtered_db_FAMSA.ref_trimmed',
        'FSLB_genes_filtered_db_FAMSA.ref_trimmed',
        'GP143_genes_filtered_db_FAMSA.ref_trimmed',
        'TM116_genes_filtered_db_FAMSA.ref_trimmed',
        'GP157_genes_filtered_db_FAMSA.ref_trimmed',
        'Mth_genes_filtered_db_FAMSA.ref_trimmed',
        'classB2_genes_filtered_db_FAMSA.ref_trimmed',
        'classB1_genes_filtered_db_FAMSA.ref_trimmed',
        'STE3_genes_filtered_db_FAMSA.ref_trimmed'
      ]
    },
    {
      name: 'Glutamate-related',
      // Two rows are too short for the label on one line.
      lines: ['Glutamate-', 'related'],
      members: [
        'classC_genes_filtered_db_FAMSA.ref_trimmed',
        'Vomeronasal2_genes_filtered_db_FAMSA.ref_trimmed'
      ]
    }
  ], []);

  /* ─── Reference GPCRdb info rows ─────────────────────────────── */
  const [showReferenceRows, setShowReferenceRows] = useState(false);
  const [showProteinRegions, setShowProteinRegions] = useState(false);
  const [regionSourceAlignment, setRegionSourceAlignment] = useState<string | null>(null);
  
  // Sync with external showReferenceRows when provided
  useEffect(() => {
    if (showReferenceRowsExternal !== undefined) {
      setShowReferenceRows(showReferenceRowsExternal);
    }
  }, [showReferenceRowsExternal]);
  
  // Sync with external showProteinRegions when provided
  useEffect(() => {
    if (showProteinRegionsExternal !== undefined) {
      setShowProteinRegions(showProteinRegionsExternal);
    }
  }, [showProteinRegionsExternal]);

  // Sync selected region source alignment when externally controlled
  useEffect(() => {
    if (regionSourceAlignmentExternal !== undefined) {
      setRegionSourceAlignment(regionSourceAlignmentExternal);
    }
  }, [regionSourceAlignmentExternal]);

  // Ensure region source is always a currently selected alignment
  useEffect(() => {
    if (selectedAlignments.length === 0) {
      setRegionSourceAlignment(null);
      return;
    }
    if (!regionSourceAlignment || !selectedAlignments.includes(regionSourceAlignment)) {
      setRegionSourceAlignment(selectedAlignments[0]);
    }
  }, [selectedAlignments, regionSourceAlignment]);
  
  const referenceInfo = useMemo(() => {
    return selectedAlignments
      .map((name) => {
        const positions = mappingData[name]?.positions || [];
        const gpcrdbMap = positions.map((position) => position?.gpcrdb || '');
        if (!gpcrdbMap.some(Boolean)) return null;
        return {
          alignmentName: name,
          label: fileBaseToFamily[name] || name,
          gpcrdbMap
        };
      })
      .filter((item): item is { alignmentName: string; label: string; gpcrdbMap: string[] } => Boolean(item));
  }, [mappingData, selectedAlignments]);

  const { tooltip, actions } = useHoverTooltip();
  const { showTooltip, moveTooltip, hideTooltip } = actions;
  const { residueColor, resetColors, ...pickers } = useResidueColors();
  const isDarkMode = useIsDark();

  // State for processed receptor data
  const [processedReceptorData, setProcessedReceptorData] = useState<ReceptorLogoData[]>([]);

  // Propagate selected alignments to parent (only if not externally controlled)
  useEffect(() => {
    if (onSelectedAlignmentsChange && selectedAlignmentsExternal === undefined) {
      onSelectedAlignmentsChange(selectedAlignments);
    }
  }, [selectedAlignments, onSelectedAlignmentsChange, selectedAlignmentsExternal]);

  // Load precomputed mapping JSON files once. Raw alignment FASTAs are build-time inputs only.
  useEffect(() => {
    let cancelled = false;

    async function loadMappings() {
      setMappingsLoaded(false);
      const entries = await Promise.all(
        fastaNames.map(async (name) => {
          const familyKey = fileBaseToFamily[name];
          if (!familyKey) return null;

          const response = await fetch(`/${mappingsDir}/${familyKey}.json`);
          if (!response.ok) {
            console.warn(`Failed to load mapping JSON for ${familyKey}: ${response.status}`);
            return null;
          }

          const mapping = (await response.json()) as FamilyMappingData;
          return [name, mapping] as const;
        })
      );
      if (cancelled) return;

      const nextMappingData: Record<string, FamilyMappingData> = {};
      entries.forEach((entry) => {
        if (entry) nextMappingData[entry[0]] = entry[1];
      });
      setMappingData(nextMappingData);
      setMappingsLoaded(true);
    }

    loadMappings().catch((error) => {
      console.error('Error loading mapping JSONs:', error);
      if (!cancelled) {
        setMappingData({});
        setMappingsLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [fastaNames, mappingsDir]);

  // Kingdom rows available per family key (from index.json), which families are expanded,
  // and the kingdom mapping JSONs, loaded the first time a family is expanded.
  const [kingdomsByFamily, setKingdomsByFamily] = useState<Record<string, string[]>>({});
  const [expandedAlignments, setExpandedAlignments] = useState<string[]>([]);
  const [kingdomMappingData, setKingdomMappingData] = useState<Record<string, FamilyMappingData>>({});

  useEffect(() => {
    let cancelled = false;
    setKingdomMappingData({});
    fetch(`/${mappingsDir}/index.json`)
      .then((res) => (res.ok ? res.json() : []))
      .then((index: Array<{ familyKey: string; kingdomOf?: string }>) => {
        if (cancelled) return;
        const byFamily: Record<string, string[]> = {};
        index.forEach((entry) => {
          if (!entry.kingdomOf) return;
          const kingdom = entry.familyKey.slice(entry.kingdomOf.length + 1);
          (byFamily[entry.kingdomOf] ||= []).push(kingdom);
        });
        setKingdomsByFamily(byFamily);
      })
      .catch(() => { if (!cancelled) setKingdomsByFamily({}); });
    return () => { cancelled = true; };
  }, [mappingsDir]);

  useEffect(() => {
    let cancelled = false;
    const missing = expandedAlignments.flatMap((name) => {
      const familyKey = fileBaseToFamily[name];
      return (kingdomsByFamily[familyKey] || [])
        .map((kingdom) => `${familyKey}_${kingdom}`)
        .filter((key) => !kingdomMappingData[key]);
    });
    if (missing.length === 0) return;
    Promise.all(missing.map(async (key) => {
      const res = await fetch(`/${mappingsDir}/${key}.json`);
      return res.ok ? ([key, (await res.json()) as FamilyMappingData] as const) : null;
    })).then((entries) => {
      if (cancelled) return;
      // keep the same object when nothing loaded (a missing kingdom file), or this effect,
      // which depends on kingdomMappingData, would fetch again forever
      if (!entries.some(Boolean)) return;
      setKingdomMappingData((prev) => {
        const next = { ...prev };
        entries.forEach((entry) => { if (entry) next[entry[0]] = entry[1]; });
        return next;
      });
    });
    return () => { cancelled = true; };
  }, [expandedAlignments, kingdomsByFamily, kingdomMappingData, mappingsDir]);

  const toggleExpanded = useCallback((alignmentName: string) => {
    setExpandedAlignments((prev) =>
      prev.includes(alignmentName) ? prev.filter((n) => n !== alignmentName) : [...prev, alignmentName]
    );
  }, []);

  // Rows in display order: each selected family, or its kingdom rows in its place when expanded.
  const displayRows = useMemo(() => selectedAlignments.flatMap((name) => {
    const familyKey = fileBaseToFamily[name];
    const kingdoms = kingdomsByFamily[familyKey] || [];
    if (!expandedAlignments.includes(name)) return [name];
    const loaded = kingdoms.filter((kingdom) => kingdomMappingData[`${familyKey}_${kingdom}`]);
    return loaded.length === kingdoms.length && loaded.length > 0
      ? loaded.map((kingdom) => kingdomRowName(name, kingdom))
      : [name];
  }), [selectedAlignments, kingdomsByFamily, expandedAlignments, kingdomMappingData]);

  // Background families (STE2, SLT_TRNS) keep their logo rows but are left out of every
  // cross-family calculation below.
  const coreAlignments = useMemo(
    () => selectedAlignments.filter((name) => !isBackgroundFamily(name)),
    [selectedAlignments]
  );

  // Build logo rows from precomputed mapping JSONs.
  useEffect(() => {
    if (!mappingsLoaded || selectedAlignments.length === 0) {
      setProcessedReceptorData([]);
      return;
    }

    const alignmentPositionData: Record<string, Record<number, PositionLogoData>> = {};
    let globalMaxPosition = 0;

    displayRows.forEach((name) => {
      const { parent, kingdom } = splitKingdomRow(name);
      const mapping = kingdom
        ? kingdomMappingData[`${fileBaseToFamily[parent]}_${kingdom}`]
        : mappingData[name];
      const positions = mapping?.positions || [];
      const positionData: Record<number, PositionLogoData> = {};
      const ref = mapping?.reference;
      const refName = ref?.accession
        ? (ref.entry ? `${ref.entry} (${ref.accession})` : ref.accession)
        : '';

      positions.forEach((position, supCol) => {
        if (!position) return;
        const hasData = Object.keys(position.residueCounts || {}).length > 0;
        const reference = refName && hasData
          ? (position.refResidue !== undefined
              ? `${refName} ${position.refAA ?? ''}${position.refResidue}`
              : `${refName}: gap`)
          : undefined;

        positionData[supCol] = {
          reference,
          position: supCol + 1,
          msaColumn: supCol,
          residueCounts: position.residueCounts || {},
          totalSequences: position.totalSequences || 0,
          informationContent: position.informationContent || 0,
          letterHeights: position.letterHeights || {},
          gpcrdb: position.gpcrdb || undefined,
          confidence: position.confidence,
          votes: position.votes,
          nReps: position.nReps
        };
      });

      alignmentPositionData[name] = positionData;
      globalMaxPosition = Math.max(globalMaxPosition, positions.length);
    });

    // Positions are chosen from the GPCR families; background rows are shown at those
    // positions. Only when nothing but background is selected do they decide themselves.
    const positionBasis = coreAlignments.length > 0 ? coreAlignments : selectedAlignments;
    let allowedPositions = new Set<number>();
    for (let pos = 0; pos < globalMaxPosition; pos++) {
      const allGaps = positionBasis.every((alignmentName) => {
        const position = alignmentPositionData[alignmentName]?.[pos];
        return !position || Object.keys(position.residueCounts || {}).length === 0;
      });

      if (allGaps) continue;

      if (minConservationThreshold > 0 && minFamiliesCount > 0) {
        let familiesAboveThreshold = 0;

        positionBasis.forEach((alignmentName) => {
          const position = alignmentPositionData[alignmentName]?.[pos];
          const totalSequences = position?.totalSequences || 0;
          const counts = Object.values(position?.residueCounts || {});
          if (totalSequences === 0 || counts.length === 0) return;

          const conservationPercentage = (Math.max(...counts) / totalSequences) * 100;
          if (conservationPercentage >= minConservationThreshold) {
            familiesAboveThreshold++;
          }
        });

        if (familiesAboveThreshold >= minFamiliesCount) {
          allowedPositions.add(pos);
        }
      } else {
        allowedPositions.add(pos);
      }
    }

    if (filteredPositions && filteredPositions.length > 0) {
      const externalSet = new Set<number>(filteredPositions);
      allowedPositions = new Set(Array.from(allowedPositions).filter((position) => externalSet.has(position)));
    }

    const finalData = displayRows.map((name) => {
      const positionData = alignmentPositionData[name] || {};
      const logoData: PositionLogoData[] = [];

      Array.from(allowedPositions)
        .sort((a, b) => a - b)
        .forEach((pos, index) => {
          const emptyPosition = {
            position: pos + 1,
            msaColumn: pos,
            residueCounts: {},
            totalSequences: 0,
            informationContent: 0,
            letterHeights: {}
          };
          // Masked: a family position below the minimum mapping confidence is covered by a
          // grey box. Only that family's position; the columns shown are chosen without the mask.
          const unmasked = positionData[pos];
          const masked = Boolean(unmasked && minMappingConfidence > 0 && (unmasked.confidence ?? 0) < minMappingConfidence);
          const currentPositionData = unmasked ? { ...unmasked, masked } : emptyPosition;
          logoData.push({
            ...currentPositionData,
            position: index + 1,
            msaColumn: pos
          });
        });

      return { receptorName: name, logoData };
    });

    setProcessedReceptorData(finalData);
  }, [
    mappingsLoaded,
    mappingData,
    kingdomMappingData,
    displayRows,
    selectedAlignments,
    coreAlignments,
    minConservationThreshold,
    minFamiliesCount,
    filteredPositions,
    minMappingConfidence
  ]);

  // Download SVG function
  const downloadSVG = () =>
    saveAxisAndChart('superfamily_logo.svg', yAxisContainerRef.current, chartContainerRef.current);

  // Render chart
  useEffect(() => {
    const yAxisContainer = yAxisContainerRef.current;
    const chartContainer = chartContainerRef.current;

    if (!yAxisContainer || !chartContainer) return;
    let cancelled = false;

    if (!mappingsLoaded || selectedAlignments.length === 0) {
      yAxisContainer.innerHTML = '';
      chartContainer.innerHTML = '';
      return;
    }

    const receptorData = processedReceptorData;
    if (!receptorData.length || !receptorData.some(d => d.logoData.length > 0)) {
      yAxisContainer.innerHTML = '';
      chartContainer.innerHTML = '';
      return;
    }

    yAxisContainer.innerHTML = '';
    chartContainer.innerHTML = '';
    loadGlyphs(receptorData.flatMap(row => row.logoData)).then(() => {
      if (!cancelled) renderChart(receptorData);
    });

    function renderChart(data: ReceptorLogoData[]) {
      if (cancelled) return;
      if (!yAxisContainer || !chartContainer) return;

      const margin = { top: 20, right: 20, bottom: 20, left: 20 };
      const barWidthEstimate = 18;

      // Collect all positions with their MSA column information
      const allPositionsWithMsa = new Map<number, number>(); // position -> msaColumn
      data.forEach((d) => {
        d.logoData.forEach((p) => {
          allPositionsWithMsa.set(p.position, p.msaColumn);
        });
      });

      // Show all positions (masking disabled)
      const positionsWithData = Array.from(allPositionsWithMsa.keys()).sort((a:number, b:number) => a - b);
      
      // Build positions array with gap indicators for non-consecutive MSA columns
      const positionsWithGaps: Array<{ position: number; isGap: boolean }> = [];
      positionsWithData.forEach((pos, index) => {
        if (index === 0) {
          positionsWithGaps.push({ position: pos, isGap: false });
        } else {
          const prevPos = positionsWithData[index - 1];
          const prevMsaCol = allPositionsWithMsa.get(prevPos) || prevPos;
          const currentMsaCol = allPositionsWithMsa.get(pos) || pos;
          // Check if MSA columns are non-consecutive
          if (currentMsaCol - prevMsaCol > 1) {
            positionsWithGaps.push({ position: -1, isGap: true }); // small gap separator
          }
          positionsWithGaps.push({ position: pos, isGap: false });
        }
      });

      const gapWidth = barWidthEstimate * 0.5; // Small gap between non-consecutive columns

      // Total width accounting for gaps
      const regularColumns = positionsWithGaps.filter(p => !p.isGap).length;
      const gapColumns = positionsWithGaps.filter(p => p.isGap).length;
      const chartContentWidth = (regularColumns * barWidthEstimate) + (gapColumns * gapWidth);
      const totalWidth = chartContentWidth + margin.left + margin.right;
      
      const gapBetweenReceptors = 5; // No gap between rows to eliminate unwanted spacing
      const logoAreaHeight = rowHeight;
      // Kingdom rows are drawn shorter than family rows.
      const kingdomRowHeight = Math.max(12, Math.round(rowHeight * 0.6));
      const rowHeights = data.map((d) => (splitKingdomRow(d.receptorName).kingdom ? kingdomRowHeight : logoAreaHeight));
      // Mapping confidence bars sit above the logo rows and push them down.
      const confidenceBarHeight = 40;
      const confidenceAreaHeight = showConfidenceBars ? confidenceBarHeight + 10 : 0;
      const rowsTop = margin.top + confidenceAreaHeight;
      const rowTops: number[] = [];
      rowHeights.reduce((top, h) => { rowTops.push(top); return top + h + gapBetweenReceptors; }, rowsTop);
      const rowsBlockHeight = rowHeights.reduce((sum, h) => sum + h, 0) + gapBetweenReceptors * (data.length - 1);
      const conservationBarHeight = 0; // Simple conservation removed
      // Dot plot removed
      const dotPlotHeight = 0;

      // Reference gpcrdb rows (optional)
      const referenceRowHeight = 30; // Increased from 16 to better fit GPCRdb numbers
      const referenceAreaHeight = (showReferenceRows && referenceInfo.length > 0) ? (referenceInfo.length * referenceRowHeight + 4) : 0; // tighter padding

      // Protein region blocks (TM1-TM7, H8, ECL2, etc.)
      const proteinRegionHeight = 25;
      let proteinRegionAreaHeight = 0;
      const proteinRegions: Array<{start: number; end: number; label: string}> = [];
      
      if (showProteinRegions && referenceInfo.length > 0) {
        // Detect protein regions from a single selected family's GPCRdb numbering.
        const regionMap: Record<string, string> = {
          '1': 'TM1',
          '2': 'TM2', 
          '3': 'TM3',
          '4': 'TM4',
          '5': 'TM5',
          '6': 'TM6',
          '7': 'TM7',
          '8': 'H8',
          '45': 'ECL2'
        };
        
        const sourceReference =
          referenceInfo.find((ref) => ref.alignmentName === regionSourceAlignment) ||
          referenceInfo[0];
        const sourceGpcrdbMap = sourceReference?.gpcrdbMap || [];

        // Step 1: explicit labels derived directly from GPCRdb prefixes.
        const explicitLabels: Array<string | null> = new Array(positionsWithData.length).fill(null);
        positionsWithData.forEach((pos, index) => {
          // Get the MSA column for this display position
          const msaCol = allPositionsWithMsa.get(pos);
          if (msaCol === undefined) {
            explicitLabels[index] = null;
            return;
          }

          const gpcrdbNumber = sourceGpcrdbMap[msaCol] || '';
          if (!gpcrdbNumber || !gpcrdbNumber.includes('x')) {
            explicitLabels[index] = null;
            return;
          }

          const prefix = gpcrdbNumber.split('x')[0];
          if (!prefix) {
            explicitLabels[index] = null;
            return;
          }

          const regionLabel = regionMap[prefix];
          if (!regionLabel) {
            explicitLabels[index] = null;
            return;
          }
          explicitLabels[index] = regionLabel;
        });

        // Step 2: infer loop/termini labels in unlabeled stretches based on neighboring anchors.
        const inferredLabels = [...explicitLabels];
        const loopBetween: Record<string, string> = {
          'TM1|TM2': 'ICL1',
          'TM2|TM3': 'ECL1',
          'TM3|TM4': 'ICL2',
          'TM4|TM5': 'ECL2',
          'TM5|TM6': 'ICL3',
          'TM6|TM7': 'ECL3',
          'TM7|H8': 'ICL4'
        };

        let firstTM1Index = -1;
        let lastTM7Index = -1;
        let lastH8Index = -1;
        inferredLabels.forEach((label, idx) => {
          if (label === 'TM1' && firstTM1Index === -1) firstTM1Index = idx;
          if (label === 'TM7') lastTM7Index = idx;
          if (label === 'H8') lastH8Index = idx;
        });

        // N-terminus: before TM1.
        if (firstTM1Index > 0) {
          for (let i = 0; i < firstTM1Index; i++) {
            if (!inferredLabels[i]) inferredLabels[i] = 'N-terminus';
          }
        }

        // C-terminus: after H8 (or after TM7 if H8 is absent).
        const cTermStart = lastH8Index >= 0 ? lastH8Index + 1 : (lastTM7Index >= 0 ? lastTM7Index + 1 : -1);
        if (cTermStart >= 0) {
          for (let i = cTermStart; i < inferredLabels.length; i++) {
            if (!inferredLabels[i]) inferredLabels[i] = 'C-terminus';
          }
        }

        // Fill interior unlabeled stretches with loop labels inferred from surrounding anchors.
        let i = 0;
        while (i < inferredLabels.length) {
          if (inferredLabels[i]) {
            i++;
            continue;
          }
          const start = i;
          while (i < inferredLabels.length && !inferredLabels[i]) i++;
          const end = i - 1;

          const leftLabel = start > 0 ? inferredLabels[start - 1] : null;
          const rightLabel = i < inferredLabels.length ? inferredLabels[i] : null;
          const inferredLoop = leftLabel && rightLabel ? loopBetween[`${leftLabel}|${rightLabel}`] : null;
          const bridgeSameLabel = leftLabel && rightLabel && leftLabel === rightLabel ? leftLabel : null;
          const bridgeECL2 =
            leftLabel && rightLabel &&
            ((leftLabel === 'TM4' && rightLabel === 'ECL2') ||
             (leftLabel === 'ECL2' && rightLabel === 'TM5') ||
             (leftLabel === 'TM4' && rightLabel === 'TM5'))
              ? 'ECL2'
              : null;
          const fillLabel = inferredLoop || bridgeSameLabel || bridgeECL2;
          if (fillLabel) {
            for (let j = start; j <= end; j++) {
              inferredLabels[j] = fillLabel;
            }
          }
        }

        // Step 3: convert labels to contiguous region blocks.
        let currentRegion: string | null = null;
        let regionStart = -1;
        inferredLabels.forEach((label, idx) => {
          if (!label) {
            if (currentRegion && regionStart >= 0) {
              proteinRegions.push({ start: regionStart, end: idx - 1, label: currentRegion });
            }
            currentRegion = null;
            regionStart = -1;
            return;
          }
          if (currentRegion === label) {
            return;
          }
          if (currentRegion && regionStart >= 0) {
            proteinRegions.push({ start: regionStart, end: idx - 1, label: currentRegion });
          }
          currentRegion = label;
          regionStart = idx;
        });
        if (currentRegion && regionStart >= 0) {
          proteinRegions.push({ start: regionStart, end: inferredLabels.length - 1, label: currentRegion });
        }

        // Merge same-label regions even when they were split by unassigned/bridged gaps.
        if (proteinRegions.length > 1) {
          const mergedRegions: Array<{ start: number; end: number; label: string }> = [];
          proteinRegions.forEach((region) => {
            const previous = mergedRegions[mergedRegions.length - 1];
            if (previous && previous.label === region.label) {
              previous.end = Math.max(previous.end, region.end);
            } else {
              mergedRegions.push({ ...region });
            }
          });
          proteinRegions.length = 0;
          proteinRegions.push(...mergedRegions);
        }
        
        proteinRegionAreaHeight = proteinRegions.length > 0 ? proteinRegionHeight + 8 : 0;
      }

      const evolutionaryPatternAreaHeight = 0;

      // Total chart height: logos + dot plot + optional reference rows + evolutionary pattern + protein regions + conservation bar + margins
      const totalHeight = confidenceAreaHeight + rowsBlockHeight + dotPlotHeight + referenceAreaHeight + proteinRegionAreaHeight + evolutionaryPatternAreaHeight + conservationBarHeight + margin.top + margin.bottom + 20;

      // Create SVGs
      const yAxisSvg = d3
        .select(yAxisContainer)
        .append('svg')
        .attr('height', totalHeight);

      // Lineages in view and the rows they span. A lineage whose rows are interrupted by others is
      // named again at each stretch.
      const lineages = receptorGroups.flatMap(group => {
        const stretches: Array<{ first: number; last: number }> = [];
        data.forEach((d, i) => {
          if (!group.members.includes(splitKingdomRow(d.receptorName).parent)) return;
          const current = stretches[stretches.length - 1];
          if (current && current.last === i - 1) current.last = i;
          else stretches.push({ first: i, last: i });
        });
        return stretches.map(({ first, last }) => ({
          ...group,
          startY: rowTops[first],
          endY: rowTops[last] + rowHeights[last],
        }));
      });

      // Lineage names run along their rows. Where that makes them overlap or leaves them cut off,
      // all of them are written horizontally, in a wider column.
      const labelLength = (text: string) => {
        const node = yAxisSvg.append('text').style('font-size', '14px').text(text);
        const length = node.node()?.getComputedTextLength() ?? 0;
        node.remove();
        return length;
      };
      const labelSpans = lineages
        .map(({ name, lines, startY, endY }) => {
          const half = Math.max(...(lines ?? [name]).map(labelLength)) / 2;
          return { top: (startY + endY) / 2 - half, bottom: (startY + endY) / 2 + half };
        })
        .sort((a, b) => a.top - b.top);
      const horizontalLineages = labelSpans.some(
        (span, i) => span.top < 0 || span.bottom > totalHeight || (i > 0 && span.top < labelSpans[i - 1].bottom)
      );

      const groupLabelWidth = horizontalLineages
        ? Math.ceil(Math.max(...lineages.map(({ name }) => labelLength(name)))) + 6
        : 56;
      const rowLabelWidth = 92;
      const axisGutter = 24;
      const yAxisWidth = groupLabelWidth + rowLabelWidth + axisGutter;
      // Keep logo row labels and reference row labels aligned to the same right edge.
      const rowLabelX = yAxisWidth - 10;
      // Per-row axis line should sit exactly at the start of the logo chart.
      const axisX = yAxisWidth - 1;
      yAxisSvg.attr('width', yAxisWidth);
      setLabelColumnWidth(yAxisWidth);

      const chartSvg = d3
        .select(chartContainer)
        .append('svg')
        .attr('width', totalWidth)
        .attr('height', totalHeight);

      // Create custom x scale that handles gaps
      const createXScale = () => {
        let currentX = 0;
        const positionToX: Record<string, number> = {};
        const bandwidth = barWidthEstimate * 0.95; // Account for padding
        
        positionsWithGaps.forEach((item) => {
          if (item.isGap) {
            currentX += gapWidth;
          } else {
            positionToX[item.position.toString()] = currentX;
            currentX += barWidthEstimate;
          }
        });
        
        return {
          bandwidth: () => bandwidth,
          range: () => [0, totalWidth],
          domain: () => positionsWithData.map(p => p.toString()),
          // Custom function to get x position
          getX: (position: string) => positionToX[position] || 0
        };
      };
      
      const x = createXScale();

      const yDomainMax = 4.32;

      // Row label nodes, so the family bracket can sit right next to its kingdom labels.
      const rowLabelNodes: Array<SVGTextElement | null> = [];

      // Create Y-axes for each receptor
      data.forEach((receptorData, receptorIndex) => {
        const receptorY = rowTops[receptorIndex];
        const rowH = rowHeights[receptorIndex];
        const yRow = d3.scaleLinear().domain([0, yDomainMax]).range([rowH, 0]);

        const { parent: rowParent, kingdom: rowKingdom } = splitKingdomRow(receptorData.receptorName);
        const yLabel = yAxisSvg
          .append('text')
          .attr('text-anchor', 'end')
          .attr('x', rowLabelX)
          .attr('y', receptorY + rowH / 2 + 5)
          .attr('class', rowKingdom ? 'text-muted-foreground fill-current' : 'text-foreground fill-current')
          .style('font-size', rowKingdom ? '11px' : '12px');

        // Format receptor name: ClassX -> Class X, except ClassOlf -> Olfactory.
        // Kingdom rows are labelled by their kingdom alone, under their family's row.
        const displayName = rowKingdom
          ? rowKingdom
          : getPlotDisplayName
            ? getPlotDisplayName(receptorData.receptorName)
            : receptorData.receptorName.split('_')[0];

        yLabel.append('tspan').text(displayName);
        rowLabelNodes[receptorIndex] = yLabel.node();

        // Families with kingdom rows: a bold label that expands them on click.
        if (!rowKingdom && (kingdomsByFamily[fileBaseToFamily[rowParent]] || []).length > 0) {
          const hint = 'Click to show conservation per Kingdom (Animals, Fungi, Plants)';
          yLabel
            .style('font-weight', 'bold')
            .style('cursor', 'pointer')
            .style('user-select', 'none')
            .on('click', () => { hideTooltip(); toggleExpanded(rowParent); })
            .on('mouseover', (event) => showTooltip(event, hint))
            .on('mousemove', moveTooltip)
            .on('mouseout', hideTooltip);
        }
        // yLabel.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Information');
        // yLabel.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Content (bits)');
        
        // Create individual y-scale for this receptor to avoid continuous lines
        const receptorY_scale = yRow;
        
        // Add y-axis line with tick marks only at min and max, no labels
        const yAxis = d3.axisLeft(receptorY_scale)
          .tickValues([0, yDomainMax])
          .tickFormat(() => '')
          .tickSize(0);
        yAxisSvg
          .append('g')
          .attr('transform', `translate(${axisX}, ${receptorY})`)
          .attr('class', 'axis')
          .call(yAxis)
          .attr('font-family', null)
          .call(g => g.select('.domain')
                         .attr('stroke', '#888')
                         .attr('stroke-width', 2));
      });

      // Expanded families: their kingdom rows replace the family row, under a bracket with the
      // family name (inside the lineage bracket). Clicking the name collapses them again.
      data.forEach((receptorData, index) => {
        const { parent, kingdom } = splitKingdomRow(receptorData.receptorName);
        if (!kingdom || (index > 0 && splitKingdomRow(data[index - 1].receptorName).parent === parent)) return;
        let last = index;
        while (last + 1 < data.length && splitKingdomRow(data[last + 1].receptorName).parent === parent) last++;

        const startY = rowTops[index];
        const endY = rowTops[last] + rowHeights[last];
        const centerY = (startY + endY) / 2;
        let labelLeft = rowLabelX;
        for (let i = index; i <= last; i++) {
          const node = rowLabelNodes[i];
          if (node) labelLeft = Math.min(labelLeft, node.getBBox().x);
        }
        const lineX = labelLeft - 5;
        yAxisSvg.append('line')
          .attr('x1', lineX)
          .attr('y1', startY)
          .attr('x2', lineX)
          .attr('y2', endY)
          .attr('stroke', '#666')
          .attr('stroke-width', 1.5)
          .attr('class', 'text-foreground stroke-current');
        const textX = lineX - 6;
        yAxisSvg.append('text')
          .attr('x', textX)
          .attr('y', centerY)
          .attr('text-anchor', 'middle')
          .attr('transform', `rotate(-90, ${textX}, ${centerY})`)
          .attr('class', 'text-foreground fill-current')
          .style('font-size', '12px')
          .style('font-weight', 'bold')
          .style('cursor', 'pointer')
          .style('user-select', 'none')
          .text(getPlotDisplayName ? getPlotDisplayName(parent) : parent.split('_')[0])
          .on('click', () => { hideTooltip(); toggleExpanded(parent); })
          .on('mouseover', (event) => showTooltip(event, 'Click to show the combined family row'))
          .on('mousemove', moveTooltip)
          .on('mouseout', hideTooltip);
      });

      // Draw lineage annotations: a line spanning the rows, with the name beside it.
      lineages.forEach(({ name, lines, startY, endY }) => {
        const centerY = (startY + endY) / 2;
        const lineX = groupLabelWidth + 6;
        yAxisSvg.append('line')
          .attr('x1', lineX)
          .attr('y1', startY)
          .attr('x2', lineX)
          .attr('y2', endY)
          .attr('stroke', '#666')
          .attr('stroke-width', 2)
          .attr('class', 'text-foreground stroke-current');

        const label = yAxisSvg.append('text')
          .attr('class', 'text-foreground fill-current')
          .style('font-size', '14px');
        if (horizontalLineages) {
          label
            .attr('x', lineX - 8)
            .attr('y', centerY + 5)
            .attr('text-anchor', 'end')
            .text(name);
          return;
        }

        const textX = lineX - 14;
        label
          .attr('x', textX)
          .attr('y', centerY)
          .attr('text-anchor', 'middle')
          .attr('transform', `rotate(-90, ${textX}, ${centerY})`);
        if (lines) {
          // Rotated text stacks its lines horizontally; the last line keeps the
          // single-line position beside the bracket and earlier ones sit to its left.
          lines.forEach((line, i) => {
            label.append('tspan')
              .attr('x', textX)
              .attr('dy', i === 0 ? `${-(lines.length - 1) * 1.15}em` : '1.15em')
              .text(line);
          });
        } else {
          label.text(name);
        }
      });

      const letterPromises: Promise<void>[] = [];
      // Grey boxes over masked positions; raised above the letters once these are drawn.
      const maskLayer = chartSvg.append('g').attr('pointer-events', 'none');

      // Render each receptor row
      data.forEach((receptorData, receptorIndex) => {
        const receptorY = rowTops[receptorIndex];
        const rowH = rowHeights[receptorIndex];
        const yRow = d3.scaleLinear().domain([0, yDomainMax]).range([rowH, 0]);
        
        receptorData.logoData.forEach((d) => {
          const positionX = x.getX(d.position.toString());
          const positionWidth = x.bandwidth();

          // Mapping confidence of this family position, in the tooltip wherever it is known.
          const confidenceLine = d.confidence !== undefined
            ? `<strong>Mapping confidence:</strong> ${d.confidence.toFixed(2)}` +
              (d.votes !== undefined && d.nReps !== undefined ? ` (${d.votes} of ${d.nReps} representatives)` : '') + '<br/>'
            : '';

          const { parent, kingdom } = splitKingdomRow(receptorData.receptorName);
          const rowName = (getDisplayName ? getDisplayName(parent) : parent) + (kingdom ? ` (${kingdom})` : '');

          letterPromises.push(drawLetterStack(chartSvg, {
            letterHeights: d.letterHeights,
            x: positionX,
            width: positionWidth,
            baseline: receptorY + yRow(0),
            scale: bits => yRow(0) - yRow(bits),
            color: residueColor,
            tooltip: actions,
            cancelled: () => cancelled,
            tooltipHtml: (residue, bits) =>
              `<strong>Alignment:</strong> ${rowName}<br/>` +
              `<strong>Position:</strong> ${d.position} (superfamily column ${d.msaColumn + 1})<br/>` +
              (d.reference ? `<strong>Reference:</strong> ${d.reference}<br/>` : '') +
              `<strong>Residue:</strong> ${residue}<br/>` +
              `<strong>Count:</strong> ${d.residueCounts[residue]} / ${d.totalSequences}<br/>` +
              `<strong>Frequency:</strong> ${((d.residueCounts[residue] / d.totalSequences) * 100).toFixed(1)}%<br/>` +
              confidenceLine +
              `<strong>Conservation:</strong> ${bits.toFixed(2)} bits`,
          }));

          if (d.masked && Object.keys(d.residueCounts).length > 0) {
            maskLayer.append('rect')
              .attr('x', positionX)
              .attr('y', receptorY)
              .attr('width', positionWidth)
              .attr('height', rowH)
              .attr('fill', '#808080')
              .attr('opacity', 0.8);
          }

        });
      });

      Promise.all(letterPromises).then(() => { if (!cancelled) maskLayer.raise(); });

      /* ─── Mapping confidence bars ─────────────────────────── */
      // Per column, the mean confidence over the shown GPCR families mapped there (a family's
      // kingdom rows share its mapping and count once; background families are left out).
      // The scale runs from the lowest to the highest mean among the shown columns.
      if (showConfidenceBars) {
        const barTop = margin.top;
        const familyRows = new Map<string, Record<number, PositionLogoData>>();
        data.forEach((row) => {
          const { parent } = splitKingdomRow(row.receptorName);
          if (isBackgroundFamily(parent) || familyRows.has(parent)) return;
          const byPos: Record<number, PositionLogoData> = {};
          row.logoData.forEach((p) => { byPos[p.position] = p; });
          familyRows.set(parent, byPos);
        });

        chartSvg.append('rect')
          .attr('x', 0)
          .attr('y', barTop)
          .attr('width', chartContentWidth)
          .attr('height', confidenceBarHeight)
          .attr('fill', '#000000')
          .attr('fill-opacity', 0.04);

        const columnConfidence: Array<{ pos: number; mean: number; n: number }> = [];
        positionsWithData.forEach((pos) => {
          const values: number[] = [];
          familyRows.forEach((byPos) => {
            const p = byPos[pos];
            if (p && p.confidence !== undefined && Object.keys(p.residueCounts).length > 0) values.push(p.confidence);
          });
          if (values.length > 0) columnConfidence.push({ pos, mean: values.reduce((sum, v) => sum + v, 0) / values.length, n: values.length });
        });
        const meanMin = columnConfidence.length ? Math.min(...columnConfidence.map((c) => c.mean)) : 0;
        const meanMax = columnConfidence.length ? Math.max(...columnConfidence.map((c) => c.mean)) : 1;
        const domain: [number, number] = meanMax > meanMin ? [meanMin, meanMax] : [Math.max(0, meanMin - 0.05), Math.min(1, meanMax + 0.05)];
        // the lowest column keeps a sliver so it is still visible and hoverable
        const barScale = d3.scaleLinear().domain(domain).range([2, confidenceBarHeight]);

        columnConfidence.forEach(({ pos, mean, n }) => {
          const h = barScale(mean);
          const msaCol = allPositionsWithMsa.get(pos);
          chartSvg.append('rect')
            .attr('x', x.getX(pos.toString()))
            .attr('y', barTop + confidenceBarHeight - h)
            .attr('width', x.bandwidth())
            .attr('height', h)
            .attr('fill', '#6B7280')
            .style('cursor', 'pointer')
            .on('mouseover', (event) => showTooltip(event,
              `<strong>Position:</strong> ${pos}` + (msaCol !== undefined ? ` (superfamily column ${msaCol + 1})` : '') + '<br/>' +
              `<strong>Mean mapping confidence:</strong> ${mean.toFixed(2)}<br/>` +
              `<strong>Families mapped:</strong> ${n} of ${familyRows.size}`))
            .on('mousemove', moveTooltip)
            .on('mouseout', hideTooltip);
        });

        const confidenceAxis = d3.axisLeft(d3.scaleLinear().domain(domain).range([confidenceBarHeight - 2, 0]))
          .tickValues(domain)
          .tickFormat((v) => d3.format('.2f')(v as number))
          .tickSize(0);
        yAxisSvg.append('g')
          .attr('transform', `translate(${axisX}, ${barTop})`)
          .attr('class', 'axis')
          .call(confidenceAxis)
          .attr('font-family', null)
          .call(g => g.select('.domain').attr('stroke', '#888').attr('stroke-width', 2))
          .selectAll('text')
          .attr('class', 'text-foreground fill-current')
          .style('font-size', '10px');
        yAxisSvg.append('text')
          .attr('text-anchor', 'end')
          .attr('x', rowLabelX - 8)
          .attr('y', barTop + confidenceBarHeight / 2 + 4)
          .attr('class', 'text-foreground fill-current')
          .style('font-size', '11px')
          .text('Mapping confidence');
      }

      /* ─── Reference GPCRdb rows ───────────────────────────── */
      if (showReferenceRows && referenceInfo.length > 0) {
        const referencePlotOffset = rowsTop + rowsBlockHeight + dotPlotHeight + evolutionaryPatternAreaHeight + 2; // tighter padding

        // Background stripes for readability
        referenceInfo.forEach((_, idx) => {
          chartSvg.append('rect')
            .attr('x', 0)
            .attr('y', referencePlotOffset + idx * referenceRowHeight)
            .attr('width', chartContentWidth)
            .attr('height', referenceRowHeight)
            .attr('fill', '#000000')
            .attr('fill-opacity', idx % 2 ? 0.03 : 0.06);
        });

        referenceInfo.forEach((ref, refIdx) => {
          const rowCenterY = referencePlotOffset + refIdx * referenceRowHeight + referenceRowHeight / 2;

          // Y-axis label for the reference gene
          // Convert label to match logo row format (e.g., classA -> Class A)
          const refDisplayName = getPlotDisplayName 
            ? getPlotDisplayName(ref.label + '_genes_filtered_db_FAMSA.ref_trimmed') 
            : ref.label;
          
          yAxisSvg.append('text')
            .attr('text-anchor', 'end')
            .attr('x', yAxisWidth - 10)
            .attr('y', rowCenterY + 4)
            .attr('class', 'text-foreground fill-current')
            .style('font-size', '12px')
            .text(refDisplayName);

          // Get the first receptor's logo data to access msaColumn information
          const firstReceptorData = data[0];
          if (firstReceptorData && firstReceptorData.logoData) {
            firstReceptorData.logoData.forEach(logoPos => {
              const displayPos = logoPos.position;
              const msaCol = logoPos.msaColumn;
              
              // Check if this position is in the displayed positions
              if (positionsWithData.includes(displayPos)) {
                const gpcr = ref.gpcrdbMap[msaCol] || '';
                if (!gpcr) return;
                const cx = x.getX(displayPos.toString()) + x.bandwidth() / 2;
                chartSvg.append('text')
                  .attr('class', 'text-foreground fill-current')
                  .style('font-size', '10px')
                  .attr('text-anchor', 'middle')
                  .attr('dominant-baseline', 'middle')
                  .attr('transform', `translate(${cx}, ${rowCenterY}) rotate(-90)`)
                  .text(gpcr);
              }
            });
          }
        });
      }

      /* ─── Protein Region blocks (TM1-TM7, H8, ECL2) ─────────────────────────────────── */
      if (proteinRegions.length > 0) {
        const proteinRegionPlotOffset = rowsTop + rowsBlockHeight + dotPlotHeight + referenceAreaHeight + evolutionaryPatternAreaHeight + 4;
        
        // Background stripe for the entire region area
        if (proteinRegions.length > 0) {
          const first = proteinRegions[0];
          const last = proteinRegions[proteinRegions.length - 1];
          const xStart = x.getX(positionsWithData[first.start].toString());
          const xEnd = x.getX(positionsWithData[last.end].toString()) + x.bandwidth();
          
          chartSvg.append('rect')
            .attr('x', xStart)
            .attr('y', proteinRegionPlotOffset)
            .attr('width', xEnd - xStart)
            .attr('height', proteinRegionHeight)
            .attr('fill', isDarkMode ? '#0A0A0B' : '#F7F7F7')
            .attr('fill-opacity', 1);
        }
        
        proteinRegions.forEach((region, regionIndex) => {
          // Calculate x positions for this region
          const startX = x.getX(positionsWithData[region.start].toString());
          const endX = x.getX(positionsWithData[region.end].toString()) + x.bandwidth();
          const blockWidth = endX - startX;
          
          // Alternating fill colors for better distinction - use solid hex colors for SVG export
          // Using lighter grays that are clearly visible
          const fillColor = regionIndex % 2 ? '#E8E8E8' : '#D8D8D8';
          const strokeColor = '#999999';
          const textColor = '#000000';
          
          // Draw region block
          chartSvg
            .append('rect')
            .attr('x', startX)
            .attr('y', proteinRegionPlotOffset)
            .attr('width', blockWidth)
            .attr('height', proteinRegionHeight)
            .attr('fill', fillColor)
            .attr('stroke', strokeColor)
            .attr('stroke-width', 0.5)
            .style('fill', fillColor); // Also set as inline style for better compatibility
          
          // Add region label (only if block is wide enough)
          if (blockWidth > 30) {
            chartSvg
              .append('text')
              .attr('x', startX + blockWidth / 2)
              .attr('y', proteinRegionPlotOffset + proteinRegionHeight / 2)
              .attr('text-anchor', 'middle')
              .attr('dominant-baseline', 'middle')
              .attr('fill', textColor)
              .attr('font-size', '11px')
              .attr('font-weight', 'bold')
              .style('fill', textColor) // Also set as inline style
              .text(region.label);
          }
        });
      }

    }

    return () => {
      cancelled = true;
      yAxisContainer.innerHTML = '';
      chartContainer.innerHTML = '';
      hideTooltip();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mappingsLoaded, 
    selectedAlignments, 
    processedReceptorData, 
    rowHeight, 
    minConservationThreshold,
    minFamiliesCount,
    showReferenceRows,
    showProteinRegions,
    showConfidenceBars,
    referenceInfo,
    residueColor,
    actions,
    getDisplayName,
    getPlotDisplayName,
    receptorGroups,
    kingdomsByFamily,
    expandedAlignments,
    toggleExpanded
  ]);

  // Keep chart mounted during loading/processing; show non-blocking overlay instead

  return (
    <div className="max-w-7xl mx-auto">
      {/* Section header + top-right download actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
        <h3 className="text-xl font-semibold">Superfamily Logo</h3>
        <div className="flex items-center gap-2 sm:justify-end">
          <button
            type="button"
            onClick={downloadSVG}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent"
          >
            <Download className="h-4 w-4" />
            Download SVG
          </button>
        </div>
      </div>

      {/* Chart container placeholder (SVGs rendered via d3) */}
      <div className="relative w-full overflow-hidden mb-4 rounded-md bg-background">
        {selectedAlignments.length === 0 && (
          <div className="w-full text-center py-12 text-muted-foreground">
            <p className="text-lg">Select families from the controls above to generate sequence logos</p>
          </div>
        )}
        <div
          ref={yAxisContainerRef}
          className="absolute left-0 top-0 z-20 h-full overflow-hidden bg-background"
          style={{ width: labelColumnWidth }}
        />
        <div className="overflow-x-auto overflow-y-hidden bg-background" style={{ paddingLeft: labelColumnWidth }}>
          <div ref={chartContainerRef} className="h-full w-max min-w-full" />
        </div>
      </div>

      <ResidueColorPickers {...pickers}>
        <ResetColorsButton onClick={resetColors} className="ml-2" />
      </ResidueColorPickers>
      <HoverTooltip tooltip={tooltip} />

    </div>
  );
};

export default SuperfamilyLogo;
