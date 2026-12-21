/** Canvas scene identifiers — extend when adding new product visual themes. */
export type SpatialSceneId = 'knowledge-core' | 'terrain-corridor';

export type SpatialEngineScene = 'core' | 'terrain';

export interface SpatialTheme {
  scene: SpatialSceneId;
  accent: string;
  accentAlt: string;
  labelKey: 'sceneKnowledgeCore' | 'sceneTerrainCorridor';
  /** Short mono tag under product name on submit cards */
  productLineSubKey: 'productLineSubQingsys' | 'productLineSubMyledger' | 'productLineSubAgentcue';
}

const PRODUCT_THEMES: Record<string, SpatialTheme> = {
  qingsys: {
    scene: 'terrain-corridor',
    accent: '#34D399',
    accentAlt: '#6366F1',
    labelKey: 'sceneTerrainCorridor',
    productLineSubKey: 'productLineSubQingsys',
  },
  myledger: {
    scene: 'knowledge-core',
    accent: '#38BDF8',
    accentAlt: '#0EA5E9',
    labelKey: 'sceneKnowledgeCore',
    productLineSubKey: 'productLineSubMyledger',
  },
  agentcue: {
    scene: 'knowledge-core',
    accent: '#A78BFA',
    accentAlt: '#818CF8',
    labelKey: 'sceneKnowledgeCore',
    productLineSubKey: 'productLineSubAgentcue',
  },
};

const DEFAULT_THEME: SpatialTheme = PRODUCT_THEMES.qingsys!;

export function getSpatialTheme(productId: string): SpatialTheme {
  return PRODUCT_THEMES[productId] ?? DEFAULT_THEME;
}

export function getSpatialEngineScene(productId: string): SpatialEngineScene {
  const theme = getSpatialTheme(productId);
  return theme.scene === 'terrain-corridor' ? 'terrain' : 'core';
}