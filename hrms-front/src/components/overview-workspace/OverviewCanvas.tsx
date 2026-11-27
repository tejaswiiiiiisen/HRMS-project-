'use client';

import React, { useCallback, useState } from 'react';
import {
    ReactFlow,
    Background,
    BackgroundVariant,
    useNodesState,
    useReactFlow,
    ReactFlowProvider,
    type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { nodeTypes } from './nodeTypes';
import { initialNodes } from './initialNodes';
import { cn } from '@/utils/cn';
import { useUserTheme } from '@/hooks/useUserTheme';
import { ZoomIn, ZoomOut, Maximize2, Monitor } from 'lucide-react';

/** Zoom limits */
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.0;

/** Custom zoom controls panel */
function ZoomControls() {
    const { zoomIn, zoomOut, fitView } = useReactFlow();

    const btnClass = cn(
        'flex items-center justify-center w-9 h-9 rounded-lg',
        'bg-white dark:bg-gray-800',
        'border border-gray-200 dark:border-gray-700',
        'text-gray-600 dark:text-gray-300',
        'hover:bg-gray-50 dark:hover:bg-gray-750',
        'hover:text-gray-900 dark:hover:text-gray-100',
        'transition-all duration-150',
        'shadow-sm hover:shadow',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
    );

    return (
        <div className="absolute bottom-4 left-4 z-10 flex flex-col gap-1.5">
            <button
                onClick={() => zoomIn({ duration: 200 })}
                className={btnClass}
                aria-label="Zoom In"
                title="Zoom In"
            >
                <ZoomIn size={16} strokeWidth={2} />
            </button>
            <button
                onClick={() => zoomOut({ duration: 200 })}
                className={btnClass}
                aria-label="Zoom Out"
                title="Zoom Out"
            >
                <ZoomOut size={16} strokeWidth={2} />
            </button>
            <button
                onClick={() => fitView({ duration: 300, padding: 0.15 })}
                className={btnClass}
                aria-label="Fit View"
                title="Fit to Screen"
            >
                <Maximize2 size={16} strokeWidth={2} />
            </button>
        </div>
    );
}

/** Mobile fallback message */
function MobileFallback() {
    return (
        <div className="flex md:hidden items-center justify-center h-full px-6">
            <div className="text-center max-w-sm">
                <div className="mx-auto flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/40 mb-5">
                    <Monitor size={28} className="text-blue-500" />
                </div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2">
                    Desktop Recommended
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                    This workspace is optimized for desktop devices. Please switch to a larger screen for the best experience.
                </p>
            </div>
        </div>
    );
}

/** Inner canvas — must be inside ReactFlowProvider */
function CanvasInner() {
    const { theme } = useUserTheme();
    const isDark = theme === 'dark';
    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);

    /** Filter out edge-related changes — extra safety */
    const handleNodesChange: OnNodesChange = useCallback(
        (changes) => {
            // Only allow position and selection changes
            const filtered = changes.filter(
                (c) => c.type === 'position' || c.type === 'select' || c.type === 'dimensions'
            );
            onNodesChange(filtered);
        },
        [onNodesChange]
    );

    return (
        <>
            {/* Mobile fallback */}
            <MobileFallback />

            {/* Desktop canvas */}
            <div className="hidden md:block w-full h-full">
                <ReactFlow
                    nodes={nodes}
                    edges={[]}
                    onNodesChange={handleNodesChange}
                    nodeTypes={nodeTypes}
                    /* ── Disable all flowchart behavior ── */
                    edgesFocusable={false}
                    edgesReconnectable={false}
                    nodesConnectable={false}
                    connectOnClick={false}
                    /* ── Zoom configuration ── */
                    minZoom={MIN_ZOOM}
                    maxZoom={MAX_ZOOM}
                    fitView
                    fitViewOptions={{ padding: 0.15 }}
                    /* ── Selection: single only ── */
                    selectionOnDrag={false}
                    multiSelectionKeyCode={null}
                    selectionKeyCode={null}
                    /* ── Canvas behavior ── */
                    panOnScroll={false}
                    panOnDrag
                    zoomOnScroll
                    zoomOnPinch
                    zoomOnDoubleClick={false}
                    /* ── Disable default controls & minimap ── */
                    proOptions={{ hideAttribution: true }}
                    /* ── Styling ── */
                    className="overview-canvas"
                    colorMode={isDark ? 'dark' : 'light'}
                >
                    <Background
                        variant={BackgroundVariant.Dots}
                        gap={20}
                        size={1}
                        color={isDark ? '#1e293b' : '#e2e8f0'}
                    />
                    <ZoomControls />
                </ReactFlow>
            </div>
        </>
    );
}

/**
 * OverviewCanvas — the main canvas component.
 * Wraps the inner canvas in a ReactFlowProvider.
 */
export default function OverviewCanvas() {
    return (
        <ReactFlowProvider>
            <CanvasInner />
        </ReactFlowProvider>
    );
}
