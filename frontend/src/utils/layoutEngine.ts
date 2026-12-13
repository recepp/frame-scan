import type {
  DoorSubtype,
  LayoutNode,
  LeafOpeningType,
  PVCProfile,
  ThresholdType,
  UnitType,
  WindowItem,
} from '../types';

let _idSeq = 1;
export function nextNodeId(prefix = 'n'): string {
  _idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${_idSeq}`;
}

export interface ComputedPane {
  nodeId: string;
  index: number;
  openingType: LeafOpeningType;
  hingeSide: 'left' | 'right' | 'bottom';
  glassType: string;
  hasFlyscreen: boolean;
  operable: boolean;
  bayXMM: number;
  bayYMM: number;
  bayWMM: number;
  bayHMM: number;
  glassWMM: number;
  glassHMM: number;
  areaM2: number;
  rectX: number;
  rectY: number;
  rectW: number;
  rectH: number;
}

export interface ComputedMullion {
  nodeId: string;
  axis: 'vertical' | 'horizontal';
  mullionType: 'standard' | 'floating';
  parentXMM: number;
  parentYMM: number;
  parentWMM: number;
  parentHMM: number;
  firstSizeMM: number;
  usableSpanMM: number;
  deductMM: number;
  xMM: number;
  yMM: number;
  wMM: number;
  hMM: number;
  rectX: number;
  rectY: number;
  rectW: number;
  rectH: number;
}

export interface ComputedLayout {
  frameOuterW: number;
  frameOuterH: number;
  frameInnerW: number;
  frameInnerH: number;
  frameTopMM: number;
  frameBottomMM: number;
  frameLeftMM: number;
  frameRightMM: number;
  effectiveSashMM: number;
  effectiveMullionMM: number;
  panes: ComputedPane[];
  mullions: ComputedMullion[];
  totalGlassM2: number;
  totalPanelM2: number;
  totalProfileMtul: number;
  warnings: string[];
  error: string | null;
}

export const LEAF_OPENING_META: Record<
  LeafOpeningType,
  { label: string; short: string; operable: boolean }
> = {
  fixed: { label: 'Sabit Cam', short: 'S', operable: false },
  single_casement: { label: 'Tek Açılım', short: 'TA', operable: true },
  tilt_turn: { label: 'Çift Açılım', short: 'ÇA', operable: true },
  vasistas: { label: 'Vasistas', short: 'V', operable: true },
  sliding: { label: 'Sürme Kanat', short: 'SR', operable: true },
  panel: { label: 'Sandviç Panel', short: 'P', operable: false },
};

export const GLASS_TYPE_OPTIONS = [
  '4+16+4 Isıcam',
  '4+16+4 Konfor',
  '4+14+4+14+4 Üçlü',
  '4+16+4 Buzlu Isıcam',
  '4+16+4 Temperli',
  '6+12+6 Lamine/Temperli',
  'Sandviç Panel (Lambri)',
];

/** Mirrors backend/internal/domain/layout.go so live canvas dimensions match server calculations 1:1. */
export function computeLayout(
  root: LayoutNode,
  openingWMM: number,
  openingHMM: number,
  profile: PVCProfile,
  thresholdType: ThresholdType = 'frame'
): ComputedLayout {
  const ov = root.overrides;
  const frameOuterW = openingWMM - 2 * profile.wall_clearance_mm;
  const frameOuterH = openingHMM - 2 * profile.wall_clearance_mm;
  const defaultBottom =
    thresholdType === 'aluminum' ? 20 : thresholdType === 'none' ? 0 : profile.frame_width_mm;
  const frameTopMM = ov?.frame_top_mm ?? profile.frame_width_mm;
  const frameBottomMM = ov?.frame_bottom_mm ?? defaultBottom;
  const frameLeftMM = ov?.frame_left_mm ?? profile.frame_width_mm;
  const frameRightMM = ov?.frame_right_mm ?? profile.frame_width_mm;
  const effectiveSashMM = ov?.sash_width_mm && ov.sash_width_mm > 0 ? ov.sash_width_mm : profile.sash_width_mm;
  const effectiveMullionMM = ov?.mullion_mm && ov.mullion_mm > 0 ? ov.mullion_mm : profile.mullion_width_mm;

  const frameInnerW = frameOuterW - frameLeftMM - frameRightMM;
  const threeSided = thresholdType === 'aluminum' || thresholdType === 'none';
  const frameInnerH = frameOuterH - frameTopMM - frameBottomMM;

  if (frameInnerW <= 40 || frameInnerH <= 40) {
    return {
      frameOuterW,
      frameOuterH,
      frameInnerW,
      frameInnerH,
      frameTopMM,
      frameBottomMM,
      frameLeftMM,
      frameRightMM,
      effectiveSashMM,
      effectiveMullionMM,
      panes: [],
      mullions: [],
      totalGlassM2: 0,
      totalPanelM2: 0,
      totalProfileMtul: 0,
      warnings: [],
      error: 'Boşluk ölçüsü seçilen profil / kenar kalınlıkları için çok küçük.',
    };
  }

  const glassAllowance = 2 * profile.glass_rebate_mm - profile.glass_clearance_mm;
  const panes: ComputedPane[] = [];
  const mullions: ComputedMullion[] = [];
  const warnings: string[] = [];
  let mullionMtul = 0;
  let sashMtul = 0;
  let error: string | null = null;

  const walk = (node: LayoutNode, xMM: number, yMM: number, wMM: number, hMM: number) => {
    if (error) return;
    if (wMM <= 0 || hMM <= 0) {
      error = 'Bir bölme için yeterli genişlik/yükseklik kalmadı.';
      return;
    }

    if (node.kind === 'leaf') {
      const bt: LeafOpeningType = node.opening_type ?? 'fixed';
      const hinge = node.hinge_side ?? (bt === 'vasistas' ? 'bottom' : 'left');
      const glassType =
        node.glass_type?.trim() ||
        (bt === 'panel' ? 'Sandviç Panel (Lambri)' : profile.glass_thickness);

      let gw: number;
      let gh: number;
      let operable = false;
      if (bt === 'fixed' || bt === 'panel') {
        gw = wMM + glassAllowance;
        gh = hMM + glassAllowance;
      } else {
        operable = true;
        const sw = wMM + 2 * profile.sash_overlap_mm;
        const sh = hMM + 2 * profile.sash_overlap_mm;
        gw = sw - 2 * effectiveSashMM + glassAllowance;
        gh = sh - 2 * effectiveSashMM + glassAllowance;
        sashMtul += (2 * (sw + sh)) / 1000;
        if (sw < 380) {
          warnings.push(`Göz ${panes.length + 1}: Kanat eni (${sw} mm) 380 mm altında.`);
        }
        if (sw > 1250) {
          warnings.push(`Göz ${panes.length + 1}: Kanat eni (${sw} mm) çok geniş (menteşe yükü).`);
        }
      }

      if (gw <= 0 || gh <= 0) {
        error = `Göz ${panes.length + 1} için net cam ölçüsü pozitif değil.`;
        return;
      }

      const areaM2 = Math.round(((gw * gh) / 1_000_000) * 1000) / 1000;
      panes.push({
        nodeId: node.id,
        index: panes.length + 1,
        openingType: bt,
        hingeSide: hinge,
        glassType,
        hasFlyscreen: !!node.has_flyscreen,
        operable,
        bayXMM: xMM,
        bayYMM: yMM,
        bayWMM: wMM,
        bayHMM: hMM,
        glassWMM: gw,
        glassHMM: gh,
        areaM2,
        rectX: xMM / frameInnerW,
        rectY: yMM / frameInnerH,
        rectW: wMM / frameInnerW,
        rectH: hMM / frameInnerH,
      });
      return;
    }

    if (!node.children || node.children.length !== 2) return;
    const mType = node.mullion_type ?? 'standard';
    const deduct = mType === 'floating' ? 0 : effectiveMullionMM;

    if (node.axis === 'vertical') {
      const usableW = wMM - deduct;
      if (usableW <= 40) {
        error = 'Dikey bölme için yeterli iç genişlik yok.';
        return;
      }
      const rawFirst =
        node.split_mm && node.split_mm > 0
          ? node.split_mm
          : Math.round(usableW * (node.ratio ?? 0.5));
      const firstW = Math.max(20, Math.min(usableW - 20, rawFirst));
      const secondW = usableW - firstW;
      if (deduct > 0) mullionMtul += hMM / 1000;

      const mx = xMM + firstW;
      mullions.push({
        nodeId: node.id,
        axis: 'vertical',
        mullionType: mType,
        parentXMM: xMM,
        parentYMM: yMM,
        parentWMM: wMM,
        parentHMM: hMM,
        firstSizeMM: firstW,
        usableSpanMM: usableW,
        deductMM: deduct,
        xMM: mx,
        yMM,
        wMM: deduct,
        hMM,
        rectX: mx / frameInnerW,
        rectY: yMM / frameInnerH,
        rectW: deduct / frameInnerW,
        rectH: hMM / frameInnerH,
      });

      walk(node.children[0], xMM, yMM, firstW, hMM);
      walk(node.children[1], xMM + firstW + deduct, yMM, secondW, hMM);
      return;
    }

    // horizontal
    const usableH = hMM - deduct;
    if (usableH <= 40) {
      error = 'Yatay bölme için yeterli iç yükseklik yok.';
      return;
    }
    const rawFirst =
      node.split_mm && node.split_mm > 0
        ? node.split_mm
        : Math.round(usableH * (node.ratio ?? 0.5));
    const firstH = Math.max(20, Math.min(usableH - 20, rawFirst));
    const secondH = usableH - firstH;
    if (deduct > 0) mullionMtul += wMM / 1000;

    const my = yMM + firstH;
    mullions.push({
      nodeId: node.id,
      axis: 'horizontal',
      mullionType: mType,
      parentXMM: xMM,
      parentYMM: yMM,
      parentWMM: wMM,
      parentHMM: hMM,
      firstSizeMM: firstH,
      usableSpanMM: usableH,
      deductMM: deduct,
      xMM,
      yMM: my,
      wMM,
      hMM: deduct,
      rectX: xMM / frameInnerW,
      rectY: my / frameInnerH,
      rectW: wMM / frameInnerW,
      rectH: deduct / frameInnerH,
    });

    walk(node.children[0], xMM, yMM, wMM, firstH);
    walk(node.children[1], xMM, yMM + firstH + deduct, wMM, secondH);
  };

  walk(root, 0, 0, frameInnerW, frameInnerH);

  const isPanel = (p: ComputedPane) =>
    p.openingType === 'panel' ||
    p.glassType.toLowerCase().includes('panel') ||
    p.glassType.toLowerCase().includes('lambri');

  const totalGlassM2 =
    Math.round(panes.reduce((sum, p) => sum + (isPanel(p) ? 0 : p.areaM2), 0) * 1000) / 1000;
  const totalPanelM2 =
    Math.round(panes.reduce((sum, p) => sum + (isPanel(p) ? p.areaM2 : 0), 0) * 1000) / 1000;
  const frameMtul = threeSided
    ? (frameOuterW + 2 * frameOuterH) / 1000
    : (2 * (frameOuterW + frameOuterH)) / 1000;
  const totalProfileMtul = Math.round((frameMtul + mullionMtul + sashMtul) * 100) / 100;

  return {
    frameOuterW,
    frameOuterH,
    frameInnerW,
    frameInnerH,
    frameTopMM,
    frameBottomMM,
    frameLeftMM,
    frameRightMM,
    effectiveSashMM,
    effectiveMullionMM,
    panes,
    mullions,
    totalGlassM2,
    totalPanelM2,
    totalProfileMtul,
    warnings,
    error,
  };
}

/** Immutable tree helpers */
export function findNode(root: LayoutNode, id: string): LayoutNode | null {
  if (root.id === id) return root;
  if (root.children) {
    return findNode(root.children[0], id) ?? findNode(root.children[1], id);
  }
  return null;
}

export function splitLeafNode(
  root: LayoutNode,
  targetId: string,
  axis: 'vertical' | 'horizontal',
  mullionType: 'standard' | 'floating' = 'standard',
  ratio = 0.5
): LayoutNode {
  if (root.id === targetId && root.kind === 'leaf') {
    const baseType: LeafOpeningType = root.opening_type ?? 'fixed';
    const firstLeaf: LayoutNode = {
      id: nextNodeId('leaf'),
      kind: 'leaf',
      opening_type: baseType,
      hinge_side: axis === 'vertical' ? 'left' : baseType === 'vasistas' ? 'bottom' : 'left',
      glass_type: root.glass_type,
    };
    const secondLeaf: LayoutNode = {
      id: nextNodeId('leaf'),
      kind: 'leaf',
      opening_type: axis === 'horizontal' ? 'fixed' : baseType === 'fixed' ? 'tilt_turn' : baseType,
      hinge_side: axis === 'vertical' ? 'right' : 'left',
      glass_type: root.glass_type,
    };
    return {
      id: nextNodeId('split'),
      kind: 'split',
      axis,
      ratio,
      mullion_type: mullionType,
      children: [firstLeaf, secondLeaf],
      ...(root.overrides ? { overrides: root.overrides } : {}),
    };
  }
  if (root.kind === 'split' && root.children) {
    return {
      ...root,
      children: [
        splitLeafNode(root.children[0], targetId, axis, mullionType, ratio),
        splitLeafNode(root.children[1], targetId, axis, mullionType, ratio),
      ],
    };
  }
  return root;
}

export function updateLeafNode(
  root: LayoutNode,
  targetId: string,
  patch: Partial<Pick<LayoutNode, 'opening_type' | 'hinge_side' | 'glass_type' | 'has_flyscreen'>>
): LayoutNode {
  if (root.id === targetId && root.kind === 'leaf') {
    return { ...root, ...patch };
  }
  if (root.kind === 'split' && root.children) {
    return {
      ...root,
      children: [
        updateLeafNode(root.children[0], targetId, patch),
        updateLeafNode(root.children[1], targetId, patch),
      ],
    };
  }
  return root;
}

export function updateSplitNode(
  root: LayoutNode,
  targetId: string,
  patch: Partial<Pick<LayoutNode, 'ratio' | 'split_mm' | 'mullion_type'>>
): LayoutNode {
  if (root.id === targetId && root.kind === 'split') {
    return { ...root, ...patch };
  }
  if (root.kind === 'split' && root.children) {
    return {
      ...root,
      children: [
        updateSplitNode(root.children[0], targetId, patch),
        updateSplitNode(root.children[1], targetId, patch),
      ],
    };
  }
  return root;
}

export function removeSplitNode(root: LayoutNode, splitId: string, keepIndex: 0 | 1 = 0): LayoutNode {
  if (root.id === splitId && root.kind === 'split' && root.children) {
    const kept = root.children[keepIndex];
    return root.overrides ? { ...kept, overrides: root.overrides } : kept;
  }
  if (root.kind === 'split' && root.children) {
    return {
      ...root,
      children: [
        removeSplitNode(root.children[0], splitId, keepIndex),
        removeSplitNode(root.children[1], splitId, keepIndex),
      ],
    };
  }
  return root;
}

export type StarterPresetId =
  | 'empty'
  | 'double'
  | 'triple'
  | 'french_double'
  | 'door_window'
  | 'top_vasistas'
  | 'wc_door'
  | 'bathroom_door'
  | 'balcony_door';

export function createStarterLayout(preset: StarterPresetId): {
  layout: LayoutNode;
  width: number;
  height: number;
  unitType?: UnitType;
  doorSubtype?: DoorSubtype;
  thresholdType?: ThresholdType;
} {
  switch (preset) {
    case 'empty':
      return {
        width: 1200,
        height: 1400,
        layout: {
          id: nextNodeId('leaf'),
          kind: 'leaf',
          opening_type: 'fixed',
          hinge_side: 'left',
        },
      };
    case 'double':
      return {
        width: 1400,
        height: 1500,
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'vertical',
          ratio: 0.5,
          mullion_type: 'standard',
          children: [
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'single_casement', hinge_side: 'left' },
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'tilt_turn', hinge_side: 'right' },
          ],
        },
      };
    case 'triple':
      return {
        width: 2100,
        height: 1500,
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'vertical',
          ratio: 0.333,
          mullion_type: 'standard',
          children: [
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'fixed' },
            {
              id: nextNodeId('split'),
              kind: 'split',
              axis: 'vertical',
              ratio: 0.5,
              mullion_type: 'standard',
              children: [
                { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'tilt_turn', hinge_side: 'left' },
                { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'fixed' },
              ],
            },
          ],
        },
      };
    case 'french_double':
      return {
        width: 1600,
        height: 2200,
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'horizontal',
          ratio: 0.65,
          mullion_type: 'standard',
          children: [
            {
              id: nextNodeId('split'),
              kind: 'split',
              axis: 'vertical',
              ratio: 0.5,
              mullion_type: 'standard',
              children: [
                { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'single_casement', hinge_side: 'left' },
                { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'tilt_turn', hinge_side: 'right' },
              ],
            },
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'fixed' },
          ],
        },
      };
    case 'door_window':
      return {
        width: 2200,
        height: 2200,
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'vertical',
          split_mm: 820,
          mullion_type: 'standard',
          children: [
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'tilt_turn', hinge_side: 'left' },
            {
              id: nextNodeId('split'),
              kind: 'split',
              axis: 'horizontal',
              split_mm: 1350,
              mullion_type: 'standard',
              children: [
                {
                  id: nextNodeId('split'),
                  kind: 'split',
                  axis: 'vertical',
                  ratio: 0.5,
                  mullion_type: 'standard',
                  children: [
                    { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'fixed' },
                    { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'single_casement', hinge_side: 'right' },
                  ],
                },
                { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'panel' },
              ],
            },
          ],
        },
      };
    case 'top_vasistas':
      return {
        width: 1200,
        height: 1800,
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'horizontal',
          split_mm: 450,
          mullion_type: 'standard',
          children: [
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'vasistas', hinge_side: 'bottom' },
            { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'fixed' },
          ],
        },
      };
    case 'wc_door':
      return {
        width: 800,
        height: 2050,
        unitType: 'door',
        doorSubtype: 'wc',
        thresholdType: 'aluminum',
        layout: {
          id: nextNodeId('leaf'),
          kind: 'leaf',
          opening_type: 'single_casement',
          hinge_side: 'left',
          glass_type: 'Sandviç Panel (Lambri)',
        },
      };
    case 'bathroom_door':
      return {
        width: 800,
        height: 2050,
        unitType: 'door',
        doorSubtype: 'bathroom',
        thresholdType: 'aluminum',
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'horizontal',
          ratio: 0.42,
          mullion_type: 'standard',
          children: [
            {
              id: nextNodeId('leaf'),
              kind: 'leaf',
              opening_type: 'single_casement',
              hinge_side: 'left',
              glass_type: '4+16+4 Buzlu Isıcam',
            },
            {
              id: nextNodeId('leaf'),
              kind: 'leaf',
              opening_type: 'panel',
              glass_type: 'Sandviç Panel (Lambri)',
            },
          ],
        },
      };
    case 'balcony_door':
      return {
        width: 900,
        height: 2150,
        unitType: 'door',
        doorSubtype: 'balcony',
        thresholdType: 'frame',
        layout: {
          id: nextNodeId('split'),
          kind: 'split',
          axis: 'horizontal',
          ratio: 0.65,
          mullion_type: 'standard',
          children: [
            {
              id: nextNodeId('leaf'),
              kind: 'leaf',
              opening_type: 'tilt_turn',
              hinge_side: 'left',
            },
            {
              id: nextNodeId('leaf'),
              kind: 'leaf',
              opening_type: 'panel',
              glass_type: 'Sandviç Panel (Lambri)',
            },
          ],
        },
      };
  }
}

/** Parses layout_json if present, otherwise builds an equivalent LayoutNode tree from a legacy window. */
export function layoutFromWindow(win: Pick<WindowItem, 'layout_json' | 'opening_type' | 'hinge_side' | 'column_count' | 'lower_transom_mm'>): LayoutNode {
  if (win.layout_json) {
    try {
      const parsed = JSON.parse(win.layout_json) as LayoutNode;
      if (parsed && (parsed.kind === 'leaf' || parsed.kind === 'split')) {
        return parsed;
      }
    } catch {
      // fall through
    }
  }
  switch (win.opening_type) {
    case 'double_casement':
      return createStarterLayout('double').layout;
    case 'triple_center_sash':
      return createStarterLayout('triple').layout;
    case 'french_double':
    case 'french_single':
    case 'french_triple':
      return createStarterLayout('french_double').layout;
    case 'fixed':
      return { id: nextNodeId('leaf'), kind: 'leaf', opening_type: 'fixed' };
    case 'single_casement':
    case 'tilt_turn':
    case 'vasistas':
      return {
        id: nextNodeId('leaf'),
        kind: 'leaf',
        opening_type: win.opening_type,
        hinge_side: (win.hinge_side as 'left' | 'right' | 'bottom') || 'left',
      };
    default:
      return createStarterLayout('double').layout;
  }
}
