---
title: "NotchPress 0.6.1: safer deletes, and where every post lives"
date: 2026-12-12
tag: Release
version: 0.6.1
summary: A safety fix. NotchPress now checks your site before deleting anything, shows where each draft lives, and clears copies of posts that have gone live.
---
Version 0.6.1 is a small release with one job: making sure a post you've published can't disappear by accident.

Here's the bug it fixes. Say you start a draft in the notch, then finish and publish it in the block editor. NotchPress still had its own copy marked as a draft, so deleting that "draft" from the notch moved the live post to your site's trash. If you're on 0.6.0 or earlier, please update.

## Delete checks the site first

Before deleting anything that's on your site, NotchPress now asks the site what state the post is really in. A draft is deleted the way it always was, with undo. If the post is published, scheduled or private, you get a choice instead:

- **Remove from NotchPress** clears the copy in the notch. The post stays up.
- **Move post to Trash** takes it down, same as trashing it in wp-admin.
- **Cancel** leaves everything alone.

If the site can't be reached, nothing is deleted.

![A "Live on your site" warning with Cancel, Remove from NotchPress, and Move post to Trash buttons]({root}assets/blog/composer-confirm-live-0.6.1.jpg)

## See where each post lives

Every row in Drafts now says where the post is: **Only on this Mac**, **Draft on site**, **Published** or **Scheduled**, with a green dot on anything readers can see. "Edited here" means you have changes that haven't been sent yet. The composer's header says the same thing.

Live posts get a View button that opens them on your site, and published posts in the **Recent on** list can be deleted too, after the same confirmation.

![The Drafts list with status lines under each post, green dots on published posts, and View buttons]({root}assets/blog/drafts-status-0.6.1.jpg)

## Published posts don't linger

When a post you started in the notch goes live, its copy in NotchPress now clears itself. Each time the notch opens or closes (at most every 30 seconds), NotchPress checks the posts it has copies of. Once a post is live and nothing you typed here is newer than the site's version, the copy goes away. If you did make newer edits, they're kept.

> **Tip:** Not sure whether a draft is safe to delete? Look for the green dot. No dot means readers can't see it.

Download 0.6.1 from the [home page]({root}), or see everything that changed in the [changelog](https://github.com/dhanson-wp/notchpress/blob/main/CHANGELOG.md).
