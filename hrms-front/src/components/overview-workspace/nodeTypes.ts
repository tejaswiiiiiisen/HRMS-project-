import type { NodeTypes } from '@xyflow/react';
import { OverviewCard } from './OverviewCard';

/**
 * React Flow nodeTypes registry.
 * Defined outside the component tree to avoid re-registration on every render.
 *
 * To add a new widget type in the future (e.g. 'chartWidget', 'tableWidget'),
 * simply import the component and add a new entry here.
 */
export const nodeTypes: NodeTypes = {
    overviewCard: OverviewCard as NodeTypes[string],
};
