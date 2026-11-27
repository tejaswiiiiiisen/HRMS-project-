import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/utils/cn";

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    showCloseButton?: boolean;
}

export function Modal({ isOpen, onClose, title, children, className, showCloseButton = true }: ModalProps) {
    useEffect(() => {
        if (!isOpen) return;

        // Cache existing overflow values
        const originalBodyOverflow = document.body.style.overflow;
        const mainElem = document.querySelector("main");
        const originalMainOverflow = mainElem ? mainElem.style.overflow : "";

        // Lock scrolls to prevent background scrolling
        document.body.style.overflow = "hidden";
        if (mainElem) {
            mainElem.style.overflow = "hidden";
        }

        // Cleanup: restore cached values
        return () => {
            document.body.style.overflow = originalBodyOverflow || "";
            if (mainElem) {
                mainElem.style.overflow = originalMainOverflow || "";
            }
        };
    }, [isOpen]);

    if (!isOpen) return null;
    if (typeof document === "undefined") return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
            {/* Backdrop click listener */}
            <div className="absolute inset-0" onClick={onClose} />
            
            <div
                className={cn(
                    "relative rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh] transition-all duration-300 animate-in zoom-in-95 duration-200",
                    "bg-white border border-gray-150 dark:border-gray-800", // Light/Dark border
                    "dark:bg-gray-900 dark:shadow-none", // Panel background
                    className
                )}
                role="dialog"
                aria-modal="true"
            >
                <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-800">
                    <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
                        {title}
                    </h2>
                    {showCloseButton && (
                        <button
                            onClick={onClose}
                            className="p-1.5 transition-all rounded-lg focus:outline-none focus:ring-2 text-gray-400 hover:text-gray-900 hover:bg-gray-100 focus:ring-blue-600 dark:hover:text-gray-105 dark:hover:bg-gray-800 dark:focus:ring-blue-500"
                            aria-label="Close modal"
                        >
                            <span className="text-xl leading-none">✕</span>
                        </button>
                    )}
                </div>
                <div className="p-6 overflow-y-auto antialiased text-gray-900 dark:text-gray-100">
                    {children}
                </div>
            </div>
        </div>,
        document.body
    );
}