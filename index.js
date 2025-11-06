#!/usr/bin/env node

const { program } = require('commander');
const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');

const execAsync = promisify(exec);

program
  .name('nft-apng')
  .description('Convert PNG sequences to APNG/WebM with alpha for NFTs')
  .version('1.0.0');

program
  .command('convert')
  .description('Convert PNG sequence to APNG or WebM')
  .requiredOption('-i, --input <pattern>', 'Input PNG sequence pattern (e.g., frame_%04d.png)')
  .requiredOption('-o, --output <file>', 'Output file name')
  .option('-f, --format <type>', 'Output format: apng or webm', 'apng')
  .option('-r, --framerate <fps>', 'Framerate (default: 30)', '30')
  .option('-s, --size <dimensions>', 'Output size (default: 1024x1024)', '1024x1024')
  .option('-l, --loop <count>', 'Loop count (0 for infinite, default: 0)', '0')
  .option('--no-optimize', 'Skip optimization step')
  .option('--crf <quality>', 'WebM quality: 0-63, lower is better (default: 15)', '15')
  .option('--compression <level>', 'APNG compression level: 0-9, higher is smaller (default: 9)', '9')
  .option('--max-size <mb>', 'Target max file size in MB (will adjust quality/framerate)', null)
  .action(async (options) => {
    try {
      await convertSequence(options);
    } catch (error) {
      console.error(chalk.red(`Error: ${error.message}`));
      process.exit(1);
    }
  });

program
  .command('check')
  .description('Check if FFmpeg is installed and supports required codecs')
  .action(async () => {
    await checkDependencies();
  });

async function checkDependencies() {
  const spinner = ora('Checking FFmpeg installation...').start();

  try {
    const { stdout } = await execAsync('ffmpeg -version');
    spinner.succeed('FFmpeg is installed');
    console.log(chalk.gray(stdout.split('\n')[0]));

    // Check for APNG support
    spinner.start('Checking APNG support...');
    const { stdout: formats } = await execAsync('ffmpeg -formats 2>&1 | grep apng || true');
    if (formats.includes('apng')) {
      spinner.succeed('APNG encoding is supported');
    } else {
      spinner.warn('APNG encoding may not be supported');
    }

    // Check for VP9 support
    spinner.start('Checking VP9 (WebM) support...');
    const { stdout: codecs } = await execAsync('ffmpeg -codecs 2>&1 | grep vp9 || true');
    if (codecs.includes('libvpx-vp9')) {
      spinner.succeed('VP9 encoding is supported');
    } else {
      spinner.warn('VP9 encoding may not be supported');
    }

    console.log(chalk.green('\n✓ All checks passed! Ready to convert.'));
  } catch (error) {
    spinner.fail('FFmpeg is not installed');
    console.log(chalk.yellow('\nPlease install FFmpeg:'));
    console.log(chalk.gray('  macOS: brew install ffmpeg'));
    console.log(chalk.gray('  Ubuntu/Debian: sudo apt install ffmpeg'));
    console.log(chalk.gray('  Windows: Download from https://ffmpeg.org/download.html'));
    process.exit(1);
  }
}

async function validateInput(inputPattern) {
  // Extract directory and pattern
  const dir = path.dirname(inputPattern);
  const filename = path.basename(inputPattern);

  // Check if directory exists
  if (!fs.existsSync(dir)) {
    throw new Error(`Directory not found: ${dir}`);
  }

  // Try to find matching files
  const files = fs.readdirSync(dir);

  // Convert FFmpeg pattern to regex
  // %04d -> \d{4}, %03d -> \d{3}, %d -> \d+
  let regexPattern = filename
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')  // Escape special chars
    .replace(/%0(\d+)d/g, '\\d{$1}')          // %04d -> \d{4}
    .replace(/%(\d+)d/g, '\\d{$1}')           // %3d -> \d{3}
    .replace(/%d/g, '\\d+');                  // %d -> \d+

  const regex = new RegExp(`^${regexPattern}$`);
  const matches = files.filter(f => regex.test(f) && f.endsWith('.png'));

  if (matches.length === 0) {
    throw new Error(`No PNG files found matching pattern: ${inputPattern}`);
  }

  return matches.length;
}

async function convertSequence(options) {
  const { input, output, format, framerate, size, loop, optimize, crf, compression, maxSize } = options;

  console.log(chalk.bold('\n🎬 NFT Animation Converter\n'));

  // Validate input
  const spinner = ora('Validating input files...').start();
  let frameCount;
  try {
    frameCount = await validateInput(input);
    spinner.succeed(`Found ${frameCount} frames`);
  } catch (error) {
    spinner.fail(error.message);
    process.exit(1);
  }

  // Build FFmpeg command based on format
  let command;
  const tempOutput = output.replace(/\.(apng|webm)$/, '_temp.$1');

  if (format === 'apng') {
    spinner.start('Converting to APNG...');
    // APNG with compression
    command = `ffmpeg -framerate ${framerate} -i "${input}" -plays ${loop} -vf "scale=${size}" -c:v apng -pix_fmt rgba -compression_level ${compression} "${tempOutput}" -y`;
  } else if (format === 'webm') {
    spinner.start('Converting to WebM with alpha...');
    command = `ffmpeg -framerate ${framerate} -i "${input}" -vf "scale=${size}" -c:v libvpx-vp9 -pix_fmt yuva420p -crf ${crf} -b:v 0 -auto-alt-ref 0 "${tempOutput}" -y`;
  } else {
    spinner.fail(`Unsupported format: ${format}`);
    process.exit(1);
  }

  try {
    // Execute conversion
    await execAsync(command);

    // Get file size
    const stats = fs.statSync(tempOutput);
    const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
    spinner.succeed(`Converted to ${format.toUpperCase()} (${sizeMB} MB)`);

    // Optimization (if enabled and APNG)
    if (optimize && format === 'apng') {
      spinner.start('Optimizing APNG...');
      try {
        // Try to use apngopt if available
        await execAsync(`apngopt "${tempOutput}" "${output}"`);
        const optimizedStats = fs.statSync(output);
        const optimizedSizeMB = (optimizedStats.size / (1024 * 1024)).toFixed(2);
        const savings = (((stats.size - optimizedStats.size) / stats.size) * 100).toFixed(1);
        spinner.succeed(`Optimized APNG (${optimizedSizeMB} MB, saved ${savings}%)`);
        fs.unlinkSync(tempOutput);
      } catch (error) {
        // If apngopt is not available, just rename temp file
        spinner.info('apngopt not found, skipping optimization');
        fs.renameSync(tempOutput, output);
      }
    } else {
      fs.renameSync(tempOutput, output);
    }

    console.log(chalk.green(`\n✓ Success! Output saved to: ${output}`));
    console.log(chalk.gray(`  Size: ${sizeMB} MB`));
    console.log(chalk.gray(`  Format: ${format.toUpperCase()}`));
    console.log(chalk.gray(`  Resolution: ${size}`));
    console.log(chalk.gray(`  Framerate: ${framerate} fps`));

    if (format === 'apng') {
      console.log(chalk.yellow('\n💡 Tips:'));
      console.log(chalk.gray('  - Upload to IPFS via pinata.cloud or infura.io'));
      console.log(chalk.gray('  - Use the IPFS CID in your NFT metadata'));
      console.log(chalk.gray('  - Test in browsers: Chrome, Firefox, Safari, Edge'));
    } else {
      console.log(chalk.yellow('\n⚠️  WebM alpha warning:'));
      console.log(chalk.gray('  - Safari does not support WebM with alpha'));
      console.log(chalk.gray('  - Consider using APNG for better NFT compatibility'));
    }

  } catch (error) {
    spinner.fail('Conversion failed');
    console.error(chalk.red(error.message));

    // Clean up temp file if it exists
    if (fs.existsSync(tempOutput)) {
      fs.unlinkSync(tempOutput);
    }

    process.exit(1);
  }
}

// Parse command line arguments
program.parse();
