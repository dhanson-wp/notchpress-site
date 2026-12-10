---
title: "NotchPress 0.6.0: links, a trash can, and fresh posts"
date: 2026-12-10
tag: Release
version: 0.6.0
summary: Link text as you write, move drafts you don't need to the trash with undo, and a notch that starts a new post instead of quietly editing one you already published.
---
Version 0.6.0 is a polish release. It fills in a few things you reach for every day, and it fixes the one that could bite: typing into a post that's already live.

## Link text as you write

Select some words and press <kbd>⌘</kbd><kbd>K</kbd>, click the **Link** button that appears by the selection, or right-click and choose **Add Link…**, then paste or type the address and press **Add**.

![Linking selected text in the NotchPress composer]({root}assets/blog/link-text-0.6.0.jpg)

- Pasting a web address over selected text links it in one step.
- Links show in blue while you write and publish as regular links.
- Put the cursor in a link and press <kbd>⌘</kbd><kbd>K</kbd> to change or remove it.

## Move drafts to the trash, with undo

Hover a draft in Drafts and click the trash button, use its right-click menu, or click the trash button at the top of the composer. A draft that's also on your site goes to the site's trash; one that's only on this Mac is deleted. Undo is offered for a few seconds, and nothing is removed until then.

A post that's already published is never trashed. On a live post, the button discards your unsent edits instead.

![The Drafts list with an Undo bar after deleting a draft, and untitled posts showing the start of their text]({root}assets/blog/drafts-trash-0.6.0.jpg)

Untitled posts in the **Recent on** list now show the start of their text instead of a column of "Untitled", which helps a lot if you post statuses and photos.

## A fresh post when you need one

Opening a post from the recent posts list used to leave it sitting in the composer. Come back an hour later, type a new thought, press the button, and you'd update that old post instead of starting a new one.

Now, when the notch opens and finds a published post that has sat untouched for more than 10 minutes, it starts a new post instead. Edits you haven't sent are kept. And while the composer does hold a live post, a banner says so, with **View** and **New post** buttons.

![The "Editing a published post" banner with View and New post buttons]({root}assets/blog/editing-published-0.6.0.jpg)

A few related fixes came along:

- Opening a post from the list reads it fresh from the site, unless you have unsent edits, so an old copy can't overwrite changes made elsewhere.
- A post saved as a draft from the notch and then published on the site is known as published the next time the list loads.

> **Tip:** Copy a link, select the words you want to link, and paste. NotchPress makes the link for you, no dialog needed.

Download 0.6.0 from the [home page]({root}), or see everything that changed in the [changelog](https://github.com/dhanson-wp/notchpress/blob/main/CHANGELOG.md).
