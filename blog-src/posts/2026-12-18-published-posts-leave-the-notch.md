---
title: "NotchPress 0.6.2: published posts leave the notch"
date: 2026-12-18
tag: Release
version: 0.6.2
summary: A small fix. A post you start in the notch and publish in the block editor now clears out when you close the notch. Plus, NotchPress has Help pages.
---
Version 0.6.2 is a small fix.

If you started a post in the notch, then finished and published it in the block editor, the notch kept showing it with all its text, marked "Published, edited". NotchPress was treating the news that the post went live as if you had edited it, so it held on to the copy to protect your "changes".

Now, once the post is live, its copy clears when you close the notch, and the next open starts a fresh post. Anything you actually type after publishing is still kept, and nothing on your site is touched.

This release also comes with [NotchPress Help]({root}docs/), a page for each task with search, also readable by AI agents.

Download 0.6.2 from the [home page]({root}), or see the [changelog](https://github.com/dhanson-wp/notchpress/blob/main/CHANGELOG.md).
