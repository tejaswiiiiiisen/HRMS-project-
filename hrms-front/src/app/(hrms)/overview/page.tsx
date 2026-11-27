// =============================================================================
// OVERVIEW PAGE — TEMPORARILY DISABLED
// The Overview Workspace (Beta) feature is disabled for now.
// All original code is preserved below as comments for future re-enablement.
// =============================================================================

'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Redirects to /dashboard while the Overview section is disabled.
 */
export default function OverviewPage() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/dashboard');
    }, [router]);
    return null;
}

// =============================================================================
// ORIGINAL CODE — PRESERVED FOR FUTURE USE
// =============================================================================
//
// 'use client';
//
// import React from 'react';
// import dynamic from 'next/dynamic';
// import { Compass, Sparkles } from 'lucide-react';
//
// /**
//  * Dynamic import with SSR disabled — React Flow requires browser APIs.
//  * This prevents hydration issues with the canvas.
//  */
// const OverviewCanvas = dynamic(
//     () => import('@/components/overview-workspace/OverviewCanvas'),
//     {
//         ssr: false,
//         loading: () => (
//             <div className="flex-1 flex items-center justify-center">
//                 <div className="flex flex-col items-center gap-3">
//                     <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
//                     <span className="text-sm font-medium text-gray-400 dark:text-gray-500">
//                         Loading workspace...
//                     </span>
//                 </div>
//             </div>
//         ),
//     }
// );
//
// export default function OverviewPage() {
//     return (
//         <div className="flex flex-col h-[calc(100vh-5rem)] -m-4 md:-m-6 lg:-m-8">
//             {/* Header Bar */}
//             <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm shrink-0">
//                 <div className="flex items-center gap-3">
//                     <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md shadow-blue-500/20">
//                         <Compass size={18} strokeWidth={2.5} className="text-white" />
//                     </div>
//                     <div>
//                         <h1 className="text-base font-bold text-gray-900 dark:text-gray-100 tracking-tight flex items-center gap-2">
//                             Overview Workspace
//                             <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
//                                 <Sparkles size={10} />
//                                 Beta
//                             </span>
//                         </h1>
//                         <p className="text-xs text-gray-500 dark:text-gray-400">
//                             Drag and arrange your modules on the canvas
//                         </p>
//                     </div>
//                 </div>
//             </div>
//
//             {/* Canvas */}
//             <div className="flex-1 min-h-0">
//                 <OverviewCanvas />
//             </div>
//         </div>
//     );
// }
