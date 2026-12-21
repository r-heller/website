---
title: "Tutorials"
description: "Explore 1,898 R tutorials in 23 topic areas, including twelve workflows, plus a four-part introduction to statistics."
---

## R tutorials

The [CTTIR tutorial collection](https://cttir.github.io/tutorials/) covers **1,898 method and workflow articles in 23 topic areas**, plus 30 decision guides and [44 Shiny guides](https://cttir.github.io/tutorials/shiny/). Choose two columns in **Explore relationships** to compare the values on an interactive chart. Select a point to inspect its row, then download the inputs, the results table, the figure and the R script to reproduce the example.

### Work through an image series

- [Build a false colour map](https://cttir.github.io/tutorials/tutorials/spectral-imaging/cube-orientation.html) and inspect the spectrum at a selected position. The [six spectral tutorials](https://cttir.github.io/tutorials/tutorials/spectral-imaging/#from-measurement-to-interpretation) continue through unmixing, incomplete time series, prediction and drift.
- [Explore a multiplex image in Seurat](https://cttir.github.io/tutorials/tutorials/spatial-imaging/seurat-protein-assay.html). The [six spatial tutorials](https://cttir.github.io/tutorials/tutorials/spatial-imaging/#from-measurement-to-interpretation) follow labelled objects into a cell table, a neighbourhood graph and an analysis of independent specimens.
- [Open the application guides](https://cttir.github.io/tutorials/shiny/) for 28 package interfaces with screenshots and independent calculations. Start with [delphyR](https://cttir.github.io/tutorials/shiny/44-delphi-round.html), [brainwritR](https://cttir.github.io/tutorials/shiny/22-writing-rounds.html) or the [spectral viewer](https://cttir.github.io/tutorials/shiny/27-cube-explorer.html).

### Start with a question

| What do you want to do? | Where to start |
|---|---|
| Choose a test and plan the sample size | [Inference](https://cttir.github.io/tutorials/tutorials/inference/) · [Sample size and power](https://cttir.github.io/tutorials/tutorials/sample-size/) |
| Check a classifier | [Classification metrics](https://cttir.github.io/tutorials/tutorials/classification-metrics/) |
| Work with image series or masks | [DICOM imaging](https://cttir.github.io/tutorials/tutorials/dicom-imaging/) · [Spectral imaging](https://cttir.github.io/tutorials/tutorials/spectral-imaging/) · [Spatial image analysis](https://cttir.github.io/tutorials/tutorials/spatial-imaging/) |
| Follow a project from data to report | [Twelve workflows with 73 runnable steps](https://cttir.github.io/tutorials/workflows.html) |
| Find compatible R packages for a method | [Compare R packages](https://cttir.github.io/tutorials/methods.html#comparisons) |

[Search all topics](https://cttir.github.io/tutorials/overview.html) or open the [decision guide](https://cttir.github.io/tutorials/decision-tree/).

[Study with a course](https://cttir.github.io/courses/) to work through five sessions on visualisation, PhenoLoom, HyperLoom or DICOM imaging. Course 3 includes a dedicated week on study planning and power.

### Try a comparison

- [Allocate sixteen observations](https://cttir.github.io/tutorials/tutorials/sample-size/inferguidr-boschloo-plotdata-allocation.html) and see why a balanced split can miss the highest power in an exact test.
- [Inspect a voxel surface](https://cttir.github.io/tutorials/tutorials/dicom-imaging/sonographr-surface-mesh.html) by comparing threshold levels, exposed faces and triangle counts.
- [Replay a walking sequence](https://cttir.github.io/tutorials/tutorials/research-tools/gaitr-gait-animate.html) and check how frame rate affects the measured peak.
- [Watch two simulated points blink](https://cttir.github.io/tutorials/tutorials/spatial-imaging/mssrscopr-mssr-stack.html) and verify that reversing the frame order preserves the reconstructed images.
- [Connect points by distance](https://cttir.github.io/tutorials/tutorials/spatial-imaging/phenoscapr-spatialnetworkplot.html) and find when the last isolated group joins the network.
- [Test a three-dimensional alignment](https://cttir.github.io/tutorials/tutorials/dicom-imaging/fracimagr-register-rigid-icp.html) against the known rotation of a point cloud.
- [Build a synthetic comparison](https://cttir.github.io/tutorials/tutorials/meta-analysis/scimapr-sm-synth.html) and check how closely it follows a series before a chosen date.
- [Select a group of observations](https://cttir.github.io/tutorials/tutorials/visualisation/linked-brushing.html) and track the same data across two charts.
- [Match two exact tests](https://cttir.github.io/tutorials/tutorials/inference/infercalcr-boschloo-test.html) by checking how infercalcR and exact2x2 define the group order.
- [Explore a spectral mixture](https://cttir.github.io/tutorials/tutorials/spectral-imaging/hyperspectr-hs-unmix-nnls.html) with hyperspectR and nnls.
- [Check a spatial embedding](https://cttir.github.io/tutorials/tutorials/spatial-imaging/phenoscapr-runumap.html) by measuring neighbour retention with phenoscapR and FNN.
- [Inspect a plotted comparison](https://cttir.github.io/tutorials/tutorials/visualisation/infereportr-statcompare.html) and recalculate the Holm adjustment behind its labels.
- [Calibrate a synthetic image](https://cttir.github.io/tutorials/tutorials/dicom-imaging/sonographr-sono-image.html) and see how pixel spacing affects area.
- [Choose a neighbour count](https://cttir.github.io/tutorials/tutorials/spectral-imaging/hypermodr-hm-tune.html) while keeping repeated spectra from the same subject together.
- [Separate tuning from calibration](https://cttir.github.io/tutorials/tutorials/spectral-imaging/hypermodr-hm-calibrate.html) and check probabilities on new groups.
- [Compare agreement and kappa](https://cttir.github.io/tutorials/tutorials/meta-analysis/revstudr-rs-vote.html) in a simulation with the same percentage of agreement in every panel.

## Tutorial series on this site

This short **R statistics tutorial series** on the site follows the analysis from the initial description of the raw data to the development and interpretation of complex statistical models. Visualisations accompany the individual steps.

The R code supplied with each tutorial can be copied and run in your own R environment to reproduce the analysis.

### Learning Path

| # | Tutorial | Topics |
|---|----------|--------|
| 1 | [Descriptive Statistics]({{< ref "01-descriptive-statistics" >}}) | Mean, median, SD, quantiles, frequency tables |
| 2 | [Data Visualisation]({{< ref "02-data-visualisation" >}}) | ggplot2, histograms, boxplots, scatterplots |
| 3 | [Inferential Statistics]({{< ref "03-inferential-statistics" >}}) | t-tests, ANOVA, chi-square, non-parametric tests |
| 4 | [Regression & Modelling]({{< ref "04-regression-modelling" >}}) | Linear models, GLM, mixed models, diagnostics |

### Prerequisites

- **R** (version 4.0+) installed — [Download R](https://cran.r-project.org/)
- **RStudio** recommended — [Download RStudio](https://posit.co/download/rstudio-desktop/)
- Packages used throughout: `tidyverse`, `ggplot2`, `car`, `lme4`

```r
# Install all required packages
install.packages(c("tidyverse", "ggplot2", "car", "lme4", "broom"))
```
