import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

// In-app account deletion (Apple 5.1.1(v), Google Play). Calls
// discstacked.delete_my_account(), which removes only DiscStacked's data and
// keeps the shared sign-in when another Belleville app still uses it.
export function DeleteAccountSection() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!user) return null;
  const confirmed = confirmText.trim().toUpperCase() === "DELETE";

  const handleDelete = async () => {
    if (!confirmed) return;
    setBusy(true);
    setError("");
    try {
      // Best effort: remove this person's avatar file (DiscStacked stores it at <user id>/avatar.<ext>).
      try {
        const { data: files } = await supabase.storage.from("avatars").list(user.id);
        const paths = (files ?? [])
          .filter((f) => f.name.startsWith("avatar."))
          .map((f) => `${user.id}/${f.name}`);
        if (paths.length) await supabase.storage.from("avatars").remove(paths);
      } catch {
        /* the account delete below still runs */
      }

      const { error: rpcError } = await supabase.rpc("delete_my_account" as never);
      if (rpcError) throw rpcError;

      setOpen(false);
      await signOut();
      toast({ title: "Account deleted", description: "Your DiscStacked collection and profile were deleted." });
      navigate("/");
    } catch (e) {
      const message = String((e as Error)?.message ?? e ?? "");
      if (/not_signed_in|JWT/i.test(message)) {
        setError("Please sign in again, then try deleting your account.");
      } else {
        setError("Something went wrong and nothing was deleted. Please try again, or email support@discstacked.app.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
          if (next) {
            setConfirmText("");
            setError("");
          }
        }}
      >
        <AlertDialogTrigger asChild>
          <Button variant="ghost" className="w-full gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive">
            <Trash2 className="h-4 w-4" />
            Delete Account
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your DiscStacked account?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes your collection, profile, share link and avatar. It can't be undone. If you want
              a copy first, use the export button in Settings before you continue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <label htmlFor="ds-delete-confirm" className="text-sm text-foreground">
              Type DELETE to confirm
            </label>
            <Input
              id="ds-delete-confirm"
              autoComplete="off"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={!confirmed || busy} onClick={handleDelete} className="gap-2">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {busy ? "Deleting..." : "Delete my account"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
