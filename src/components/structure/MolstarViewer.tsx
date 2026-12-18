'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from 'next-themes';
import { StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure';
import { createPluginUI } from 'molstar/lib/mol-plugin-ui';
import type { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';
import { renderReact18 } from 'molstar/lib/mol-plugin-ui/react18';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';
import { Color } from 'molstar/lib/mol-util/color';
import 'molstar/build/viewer/molstar.css';
import './molstar-dark.css';
import './molstar-overrides.css';
import { setPngResolution } from '@/lib/png';
import { addLegend, type ImageLegend } from '@/lib/structure/legend';
import type { Chain } from '@/lib/structure/compare';
import type { LoadedStructure } from '@/lib/structure/sources';
import { openStructure, type ViewerStyle } from './show-structure';

/** The residue, or ligand, under the mouse. */
export interface HoveredResidue {
  /** label_asym_id */
  chain: string;
  /** label_seq_id */
  seqId: number;
  /** name and number given by the authors, and their chain, e.g. ARG 131, chain A */
  name: string;
}

interface MolstarViewerProps {
  structure: LoadedStructure;
  /** Called with the chains and the names of the ligands when the structure is read. Nothing is drawn until there is a style for them. */
  onRead: (chains: Chain[], ligands: string[]) => void;
  style: ViewerStyle | null;
  /** HTML of the tooltip of a residue */
  tooltip: (residue: HoveredResidue) => string;
  /** Called with the function that downloads the current view once the structure is shown, and with null when it is gone. */
  onDownloadReady?: (download: DownloadImage | null) => void;
}

/** Saves the current view; a legend, if given, is drawn below it. */
export type DownloadImage = (filename: string, legend?: ImageLegend) => Promise<void>;

/** Downloaded images are for print: 600 dpi at the width of a full-page figure (180 mm), so 4252 pixels. */
const IMAGE_DPI = 600;
const IMAGE_SIZE = Math.round((180 / 25.4) * IMAGE_DPI);

/** Save the view as a PNG: same angle, zoom and colors as on the screen, at print resolution and without background. */
async function downloadImage(plugin: PluginUIContext, filename: string, legend?: ImageLegend) {
  const screenshot = plugin.helpers.viewportScreenshot;
  const webgl = plugin.canvas3d?.webgl;
  const width = webgl?.gl.drawingBufferWidth;
  const height = webgl?.gl.drawingBufferHeight;
  if (!screenshot || !webgl || !width || !height) throw new Error('There is no view to save');

  // Mol* allows half of the largest texture of the graphics card, which is less than the print size on some.
  const largest = Math.floor(Math.min(webgl.maxRenderbufferSize, webgl.maxTextureSize) / 2);
  const scale = Math.min(IMAGE_SIZE, largest) / Math.max(width, height);
  const { values, relativeCrop } = screenshot.behaviors;
  const before = { values: values.value, crop: relativeCrop.value };
  values.next({
    ...before.values,
    format: { name: 'png', params: {} },
    transparent: true,
    resolution: {
      name: 'custom',
      params: { width: Math.round(width * scale), height: Math.round(height * scale) },
    },
  });
  screenshot.resetCrop();
  try {
    const view = await screenshot.getImageDataUri();
    const image = await fetch(legend ? await addLegend(view, legend) : view);
    const png = setPngResolution(new Uint8Array(await image.arrayBuffer()), IMAGE_DPI);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } finally {
    // the screenshot panel of Mol* uses the same settings
    values.next(before.values);
    relativeCrop.next(before.crop);
  }
}

/** Use the background of the viewer element, so that the canvas follows the light and dark mode of the site. */
function matchBackground(plugin: PluginUIContext, element: HTMLElement) {
  const [r, g, b] = getComputedStyle(element).backgroundColor.match(/\d+(\.\d+)?/g)?.map(Number) ?? [255, 255, 255];
  plugin.canvas3d?.setProps({ renderer: { backgroundColor: Color.fromRgb(r, g, b) } });
}

/**
 * A Mol* viewer of one structure, colored residue by residue. It fills its parent.
 * Mol* is large: load this component only when a structure is requested.
 */
export default function MolstarViewer({ structure, onRead, style, tooltip, onDownloadReady }: MolstarViewerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pluginRef = useRef<PluginUIContext | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [hovered, setHovered] = useState<HoveredResidue | null>(null);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const { resolvedTheme } = useTheme();

  // The wanted style, and the function that draws it once the structure is there.
  const styleRef = useRef(style);
  const restyleRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Mol* keeps its own React root, so each run gets a new element.
    const target = document.createElement('div');
    target.style.cssText = 'position:absolute;inset:0';
    host.appendChild(target);

    let cancelled = false;
    let plugin: PluginUIContext | null = null;
    setStatus('loading');

    const start = async () => {
      const spec = DefaultPluginUISpec();
      plugin = await createPluginUI({
        target,
        render: renderReact18,
        spec: {
          ...spec,
          layout: { initial: { isExpanded: false, showControls: false } },
          components: { ...spec.components, remoteState: 'none' },
        },
      });
      if (cancelled) return;
      pluginRef.current = plugin;
      matchBackground(plugin, host);
      // By default Mol* ignores the mouse on parts that are less than half opaque.
      plugin.canvas3d?.setProps({ renderer: { pickingAlphaThreshold: 0.02 } });
      plugin.behaviors.interaction.hover.subscribe(({ current }) => {
        const loci = current.loci;
        const location = StructureElement.Loci.is(loci) ? StructureElement.Loci.getFirstLocation(loci) : undefined;
        const { chain, residue, atom } = StructureProperties;
        setHovered(
          location
            ? {
                chain: chain.label_asym_id(location),
                seqId: residue.label_seq_id(location),
                name: `${atom.auth_comp_id(location)} ${residue.auth_seq_id(location)}${residue.pdbx_PDB_ins_code(location)}, chain ${chain.auth_asym_id(location)}`,
              }
            : null
        );
      });

      let drawn: ViewerStyle | null = null;
      const { chains, ligands, draw } = await openStructure(plugin, structure);
      if (cancelled) return;

      // The sliders move faster than the structure is drawn: draw one style at a time, then the latest one.
      let busy = false;
      restyleRef.current = async () => {
        if (busy) return;
        busy = true;
        try {
          while (!cancelled && styleRef.current && drawn !== styleRef.current) {
            const next: ViewerStyle = styleRef.current;
            await draw(next);
            const moved = drawn?.receptors[0]?.chain !== next.receptors[0]?.chain;
            drawn = next;
            if (moved && !cancelled) {
              plugin?.managers.camera.reset(undefined, 0);
              setStatus('ready');
            }
          }
        } catch (err) {
          if (cancelled) return;
          console.error('Error drawing the structure:', err);
          if (!drawn) setStatus('error');
        } finally {
          busy = false;
        }
      };
      onRead(chains, ligands);
      restyleRef.current();
    };

    const started = start().catch(err => {
      if (cancelled) return;
      console.error('Error loading the structure:', err);
      setStatus('error');
    });

    return () => {
      cancelled = true;
      pluginRef.current = null;
      restyleRef.current = null;
      setHovered(null);
      // Wait for a start that is still running, and leave React's render before unmounting the root of Mol*.
      started.finally(() => {
        plugin?.dispose();
        target.remove();
      });
    };
  }, [structure, onRead]);

  useEffect(() => {
    const plugin = pluginRef.current;
    if (status !== 'ready' || !plugin) return;
    onDownloadReady?.((filename, legend) => downloadImage(plugin, filename, legend));
    return () => onDownloadReady?.(null);
  }, [status, onDownloadReady]);

  useEffect(() => {
    styleRef.current = style;
    restyleRef.current?.();
  }, [style]);

  useEffect(() => {
    // The theme provider changes the class of the page after this effect.
    const frame = requestAnimationFrame(() => {
      if (pluginRef.current && hostRef.current) matchBackground(pluginRef.current, hostRef.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme]);

  return (
    <div
      className="absolute inset-0"
      onMouseMove={e => setMouse({ x: e.clientX, y: e.clientY })}
      onMouseLeave={() => setHovered(null)}
    >
      <div ref={hostRef} className="absolute inset-0 bg-card" />
      {status !== 'ready' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-card">
          {status === 'loading' ? (
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-foreground" />
          ) : (
            <p className="text-destructive">The structure could not be read.</p>
          )}
        </div>
      )}
      {hovered !== null &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[70] max-w-[250px] break-words rounded border border-gray-300 bg-white px-1 py-0.5 text-xs leading-tight text-black shadow-lg sm:max-w-sm sm:px-2 sm:py-1 sm:text-sm sm:leading-normal dark:border-gray-600 dark:bg-black dark:text-white"
            style={{ left: Math.min(mouse.x + 10, window.innerWidth - 260), top: Math.max(mouse.y - 50, 10) }}
            dangerouslySetInnerHTML={{ __html: tooltip(hovered) }}
          />,
          document.body
        )}
    </div>
  );
}
