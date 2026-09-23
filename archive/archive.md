---
layout: default
title: archive
permalink: /archive/
---

<div class="page-wrap">
  <div class="accent-bar"></div>
  <div class="content post-content">

    <header class="post-header">
      <a href="/" class="btn-home">back home</a>
      <div class="post-header-meta">
        <h1 class="post-header-title">everything i've written</h1>
        <span class="post-header-date">{{ site.posts.size }} post{% if site.posts.size != 1 %}s{% endif %}</span>
      </div>
    </header>

    <div class="main" style="max-width:820px">
      {% assign posts_sorted = site.posts | sort: "date" | reverse %}
      {% for post in posts_sorted %}
      <article class="post-entry">
        <div class="post-meta">
          <a href="{{ post.url | relative_url }}"><h2 class="post-title">{{ post.title }}</h2></a>
          <span class="post-date">{{ post.date | date: "%b %-d, %Y" }}</span>
        </div>
        {% if post.description %}
        <p class="post-sub">{{ post.description }}</p>
        {% endif %}
      </article>
      {% endfor %}
    </div>

  </div>
</div>
