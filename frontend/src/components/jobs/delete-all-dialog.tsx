"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancelButton,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface DeleteAllDialogProps {
  count: number;
  disabled?: boolean;
  onDeleteAll: () => Promise<void> | void;
}

export function DeleteAllDialog({ count, disabled, onDeleteAll }: DeleteAllDialogProps) {
  const [typedValue, setTypedValue] = useState("");
  const canDelete = typedValue === "DELETE ALL JOBS" && count > 0 && !disabled;

  return (
    <AlertDialog onOpenChange={(open) => !open && setTypedValue("")}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled || count === 0} className="text-destructive hover:text-destructive">
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete all
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete all jobs?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete every job in your pipeline. {count} job{count === 1 ? "" : "s"} will be removed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-2">
          <label htmlFor="delete-all-confirm" className="text-sm font-medium">
            To continue, type DELETE ALL JOBS below.
          </label>
          <Input id="delete-all-confirm" value={typedValue} onChange={(event) => setTypedValue(event.target.value)} autoComplete="off" />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancelButton>Cancel</AlertDialogCancelButton>
          <Button variant="destructive" disabled={!canDelete} onClick={onDeleteAll}>
            Delete all jobs
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
