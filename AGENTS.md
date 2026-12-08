<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep the pincode directory server-only; the contact city lookup uses the privileged server client so browser users cannot enumerate the directory.
- Use the shared Google Calendar URL helper for manual single-occurrence exports; UTC timed reminders and date-only all-day milestones avoid timezone shifts without requiring account access.
