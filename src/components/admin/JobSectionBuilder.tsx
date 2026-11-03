"use client";

import React, { useState } from "react";
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Sparkles,
  GripVertical,
  Type,
  List,
  Tags,
  FileText,
  AlertCircle,
  Copy,
  Layers,
  HelpCircle,
} from "lucide-react";
import {
  JobSectionConfig,
  SectionContentType,
  getJobSectionIcon,
  PRESET_CUSTOM_SECTIONS,
} from "@/lib/data/jobSections";
import { JobSectionIconPicker } from "./JobSectionIconPicker";

export interface JobSectionBuilderProps {
  sections: JobSectionConfig[];
  onChange: (sections: JobSectionConfig[]) => void;
}

export function JobSectionBuilder({ sections, onChange }: JobSectionBuilderProps) {
  const [activeIconPicker, setActiveIconPicker] = useState<{
    sectionId: string;
    currentIcon: string;
    sectionTitle: string;
  } | null>(null);

  const [bulkEditSectionId, setBulkEditSectionId] = useState<string | null>(null);
  const [bulkEditText, setBulkEditText] = useState("");
  const [newTagInput, setNewTagInput] = useState<{ [sectionId: string]: string }>({});
  const [newItemInput, setNewItemInput] = useState<{ [sectionId: string]: string }>({});
  const [showAddMenu, setShowAddMenu] = useState(false);

  // Helper to update sections immutably
  const updateSection = (id: string, updater: (sec: JobSectionConfig) => JobSectionConfig) => {
    const updated = sections.map((sec) => (sec.id === id ? updater(sec) : sec));
    onChange(updated);
  };

  // Reorder sections
  const moveSection = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sections.length) return;

    const newSections = [...sections];
    const [moved] = newSections.splice(index, 1);
    newSections.splice(targetIndex, 0, moved);

    // Re-assign orders
    const reordered = newSections.map((s, idx) => ({ ...s, order: idx }));
    onChange(reordered);
  };

  // Remove section
  const removeSection = (id: string) => {
    const filtered = sections.filter((s) => s.id !== id);
    const reordered = filtered.map((s, idx) => ({ ...s, order: idx }));
    onChange(reordered);
  };

  // Add Item to a list section
  const handleAddItem = (sectionId: string) => {
    const text = (newItemInput[sectionId] || "").trim();
    if (!text) return;

    updateSection(sectionId, (sec) => ({
      ...sec,
      items: [...sec.items, text],
    }));

    setNewItemInput((prev) => ({ ...prev, [sectionId]: "" }));
  };

  // Remove Item from a list/tag section
  const handleRemoveItem = (sectionId: string, itemIndex: number) => {
    updateSection(sectionId, (sec) => ({
      ...sec,
      items: sec.items.filter((_, idx) => idx !== itemIndex),
    }));
  };

  // Move Item up/down within list
  const handleMoveItem = (sectionId: string, itemIndex: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? itemIndex - 1 : itemIndex + 1;
    updateSection(sectionId, (sec) => {
      if (targetIndex < 0 || targetIndex >= sec.items.length) return sec;
      const newItems = [...sec.items];
      const [moved] = newItems.splice(itemIndex, 1);
      newItems.splice(targetIndex, 0, moved);
      return { ...sec, items: newItems };
    });
  };

  // Edit item text directly
  const handleEditItemText = (sectionId: string, itemIndex: number, newText: string) => {
    updateSection(sectionId, (sec) => {
      const newItems = [...sec.items];
      newItems[itemIndex] = newText;
      return { ...sec, items: newItems };
    });
  };

  // Add Tag
  const handleAddTag = (sectionId: string) => {
    const tag = (newTagInput[sectionId] || "").trim();
    if (!tag) return;

    // Split by comma in case user pasted "React, TypeScript, SQL"
    const parsedTags = tag
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    updateSection(sectionId, (sec) => {
      const existing = new Set(sec.items);
      const toAdd = parsedTags.filter((t) => !existing.has(t));
      return {
        ...sec,
        items: [...sec.items, ...toAdd],
      };
    });

    setNewTagInput((prev) => ({ ...prev, [sectionId]: "" }));
  };

  // Open Bulk Editor
  const openBulkEditor = (section: JobSectionConfig) => {
    setBulkEditSectionId(section.id);
    setBulkEditText(section.items.join("\n"));
  };

  // Apply Bulk Editor
  const applyBulkEditor = (sectionId: string) => {
    const lines = bulkEditText
      .split("\n")
      .map((l) => l.trim().replace(/^[-*•]\s*/, "")) // Clean bullet prefixes if pasted
      .filter(Boolean);

    updateSection(sectionId, (sec) => ({
      ...sec,
      items: lines,
    }));
    setBulkEditSectionId(null);
    setBulkEditText("");
  };

  // Add Custom Section
  const handleAddCustomSection = (
    title: string,
    icon: string,
    contentType: SectionContentType,
    defaultItems: string[] = [],
    defaultContent: string = ""
  ) => {
    const newId = `sec-custom-${Date.now()}`;
    const newSection: JobSectionConfig = {
      id: newId,
      title,
      icon,
      order: sections.length,
      isVisible: true,
      contentType,
      items: defaultItems,
      content: defaultContent,
    };
    onChange([...sections, newSection]);
    setShowAddMenu(false);
  };

  return (
    <div className="space-y-6">
      {/* Icon Picker Modal */}
      {activeIconPicker && (
        <JobSectionIconPicker
          isOpen={true}
          selectedIcon={activeIconPicker.currentIcon}
          title={`Choose Icon for "${activeIconPicker.sectionTitle}"`}
          onSelect={(newIcon) => {
            updateSection(activeIconPicker.sectionId, (sec) => ({
              ...sec,
              icon: newIcon,
            }));
          }}
          onClose={() => setActiveIconPicker(null)}
        />
      )}

      {/* Sections List */}
      <div className="space-y-4">
        {sections.map((section, index) => {
          const IconComp = getJobSectionIcon(section.icon);
          const isBulkEditing = bulkEditSectionId === section.id;

          return (
            <div
              key={section.id}
              className={`rounded-2xl border transition-all ${
                section.isVisible
                  ? "bg-[#090b14]/90 border-slate-700/80 shadow-lg"
                  : "bg-slate-950/60 border-slate-800/60 opacity-60"
              }`}
            >
              {/* Section Header */}
              <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/5 bg-slate-900/50 rounded-t-2xl">
                <div className="flex items-center gap-3 flex-1 min-w-[260px]">
                  {/* Order & Icon trigger */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="w-6 h-6 rounded-lg bg-slate-800 text-slate-400 font-mono text-[11px] font-bold flex items-center justify-center">
                      {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIconPicker({
                          sectionId: section.id,
                          currentIcon: section.icon,
                          sectionTitle: section.title,
                        })
                      }
                      title="Click to change section icon"
                      className="p-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 hover:text-indigo-300 border border-indigo-500/20 transition-all cursor-pointer flex items-center gap-1.5 group"
                    >
                      <IconComp className="w-4 h-4" />
                      <span className="text-[10px] uppercase font-bold tracking-wider hidden sm:inline opacity-75 group-hover:opacity-100">
                        {section.icon}
                      </span>
                    </button>
                  </div>

                  {/* Section Title Input */}
                  <input
                    type="text"
                    value={section.title}
                    onChange={(e) =>
                      updateSection(section.id, (sec) => ({
                        ...sec,
                        title: e.target.value,
                      }))
                    }
                    placeholder="Section Title"
                    className="flex-1 px-3 py-1.5 bg-slate-950 border border-white/10 rounded-xl text-sm font-bold text-white focus:outline-none focus:border-indigo-500 transition-colors"
                  />

                  {/* Content Type Badge */}
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-mono uppercase tracking-wider hidden md:inline">
                    {section.contentType}
                  </span>
                </div>

                {/* Section Controls: Reorder, Visibility, Delete */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveSection(index, "up")}
                    disabled={index === 0}
                    title="Move section up"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(index, "down")}
                    disabled={index === sections.length - 1}
                    title="Move section down"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateSection(section.id, (sec) => ({
                        ...sec,
                        isVisible: !sec.isVisible,
                      }))
                    }
                    title={section.isVisible ? "Section is visible (click to hide)" : "Section is hidden (click to show)"}
                    className={`p-1.5 rounded-lg transition-colors ${
                      section.isVisible
                        ? "text-emerald-400 hover:bg-emerald-500/10"
                        : "text-slate-500 hover:bg-white/5"
                    }`}
                  >
                    {section.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => removeSection(section.id)}
                    title="Delete section"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors ml-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Section Body */}
              <div className="p-4 space-y-3">
                {/* 1. LIST TYPE CONTENT */}
                {section.contentType === "list" && (
                  <div className="space-y-3">
                    {isBulkEditing ? (
                      /* Bulk Edit Mode */
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Paste or edit lines (each line becomes one bullet point):</span>
                          <button
                            type="button"
                            onClick={() => setBulkEditSectionId(null)}
                            className="text-slate-400 hover:text-white underline"
                          >
                            Cancel
                          </button>
                        </div>
                        <textarea
                          rows={6}
                          value={bulkEditText}
                          onChange={(e) => setBulkEditText(e.target.value)}
                          placeholder="Line 1&#10;Line 2&#10;Line 3"
                          className="w-full p-3 bg-slate-950 border border-white/10 rounded-xl text-xs text-white font-mono placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => applyBulkEditor(section.id)}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold"
                          >
                            Apply Lines
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Standard Item-by-Item List */
                      <div className="space-y-2">
                        {/* Items list */}
                        {section.items.map((item, itemIdx) => (
                          <div
                            key={itemIdx}
                            className="flex items-center gap-2 p-2 bg-slate-950/70 border border-white/5 rounded-xl group hover:border-slate-700/80 transition-all"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0 mx-1" />
                            <input
                              type="text"
                              value={item}
                              onChange={(e) =>
                                handleEditItemText(section.id, itemIdx, e.target.value)
                              }
                              className="flex-1 bg-transparent text-xs text-slate-200 focus:outline-none focus:text-white transition-colors"
                            />
                            <div className="flex items-center opacity-40 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => handleMoveItem(section.id, itemIdx, "up")}
                                disabled={itemIdx === 0}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-20"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveItem(section.id, itemIdx, "down")}
                                disabled={itemIdx === section.items.length - 1}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-20"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(section.id, itemIdx)}
                                className="p-1 text-slate-500 hover:text-rose-400 ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {section.items.length === 0 && (
                          <div className="py-4 text-center text-xs text-slate-500 italic border border-dashed border-white/5 rounded-xl">
                            No items added yet. Enter items below or click &quot;Bulk Paste&quot;.
                          </div>
                        )}

                        {/* Add Item row */}
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="Add item (e.g., Develop REST APIs, B.Tech 2025 batch)..."
                            value={newItemInput[section.id] || ""}
                            onChange={(e) =>
                              setNewItemInput((prev) => ({
                                ...prev,
                                [section.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddItem(section.id);
                              }
                            }}
                            className="flex-1 px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddItem(section.id)}
                            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openBulkEditor(section)}
                            title="Paste multiple items at once"
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-medium transition-colors cursor-pointer"
                          >
                            Bulk Paste
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. TAGS TYPE CONTENT (Skills, Tools) */}
                {section.contentType === "tags" && (
                  <div className="space-y-3">
                    {/* Tags container */}
                    <div className="flex flex-wrap gap-1.5 min-h-[38px] p-2 bg-slate-950/70 border border-white/5 rounded-xl">
                      {section.items.map((tag, tagIdx) => (
                        <span
                          key={tagIdx}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold"
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(section.id, tagIdx)}
                            className="hover:text-rose-400 transition-colors"
                          >
                            &times;
                          </button>
                        </span>
                      ))}

                      {section.items.length === 0 && (
                        <span className="text-xs text-slate-500 italic py-1">
                          No skills or tags added yet. Type below and press Enter or comma.
                        </span>
                      )}
                    </div>

                    {/* Tag input row */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Type skill tag (e.g. Python, Docker, PyTorch) and press Enter or comma..."
                        value={newTagInput[section.id] || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.endsWith(",")) {
                            handleAddTag(section.id);
                          } else {
                            setNewTagInput((prev) => ({
                              ...prev,
                              [section.id]: val,
                            }));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTag(section.id);
                          }
                        }}
                        className="flex-1 px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddTag(section.id)}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Tag</span>
                      </button>
                    </div>

                    {/* Quick Suggestions */}
                    <div className="flex flex-wrap items-center gap-1 pt-1 text-[11px] text-slate-500">
                      <span>Quick add:</span>
                      {["Python", "TypeScript", "React", "Node.js", "Java", "Docker", "SQL", "AWS", "PyTorch", "Kubernetes"].map(
                        (suggested) => (
                          <button
                            key={suggested}
                            type="button"
                            onClick={() => {
                              if (!section.items.includes(suggested)) {
                                updateSection(section.id, (sec) => ({
                                  ...sec,
                                  items: [...sec.items, suggested],
                                }));
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          >
                            +{suggested}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* 3. TEXT TYPE CONTENT (Paragraphs, Instructions) */}
                {section.contentType === "text" && (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={section.content || ""}
                      onChange={(e) =>
                        updateSection(section.id, (sec) => ({
                          ...sec,
                          content: e.target.value,
                        }))
                      }
                      placeholder="Enter description, process details, guidelines or notes..."
                      className="w-full p-3 bg-slate-950 border border-white/10 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors leading-relaxed"
                    />
                    <div className="text-[11px] text-slate-500">
                      * Text paragraphs will be displayed cleanly on the public job page. Empty text sections will be omitted.
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Custom Section Controls */}
      <div className="pt-2 border-t border-white/5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-300">
              Need custom sections?
            </span>
            <span className="text-[11px] text-slate-500">
              Add unique interview stages, learning goals, or company guidelines.
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowAddMenu(!showAddMenu)}
              className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Custom Section</span>
            </button>

            {/* Presets Dropdown */}
            {showAddMenu && (
              <div className="absolute right-0 bottom-full mb-2 w-80 bg-[#090b14] border border-slate-700 rounded-2xl shadow-2xl p-2 z-30 space-y-1 animate-in zoom-in-95 duration-150">
                <div className="px-3 py-1.5 text-[10px] uppercase font-mono font-bold text-slate-400 tracking-wider">
                  Preset Templates
                </div>

                {PRESET_CUSTOM_SECTIONS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      handleAddCustomSection(
                        preset.title,
                        preset.icon,
                        preset.contentType,
                        preset.defaultItems,
                        preset.defaultContent
                      )
                    }
                    className="w-full text-left p-2.5 rounded-xl hover:bg-slate-800 text-xs text-slate-200 hover:text-white transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-medium truncate">{preset.title}</span>
                  </button>
                ))}

                <div className="pt-1 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() =>
                      handleAddCustomSection(
                        "New Custom Section",
                        "layers",
                        "list",
                        ["Sample item 1"]
                      )
                    }
                    className="w-full text-left p-2.5 rounded-xl hover:bg-indigo-600/20 text-xs text-indigo-300 font-semibold transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                      <Plus className="w-3.5 h-3.5" />
                    </span>
                    <span>Blank Custom Section</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
