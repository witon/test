/**
 * TTS Batch Generator (Node.js)
 * 使用 Windows SAPI
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { program } = require('commander');

const DEFAULT_OUTPUT_DIR = 'output';

program
  .name('tts_generator')
  .description('TTS Batch Generator (Windows SAPI)')
  .version('1.0.0');

program
  .argument('[texts...]', 'Texts to convert')
  .option('--list <file>', 'Read from text file')
  .option('--input <file>', 'Read from JSON file')
  .option('-o, --output <dir>', 'Output folder', DEFAULT_OUTPUT_DIR)
  .option('--rate <rate>', 'Rate (-10 to 10)', '0')
  .action(async (texts, options) => {
    let allTexts = [];
    
    if (options.list) {
      const content = fs.readFileSync(options.list, 'utf-8');
      allTexts = content.split('\n').map(line => line.trim()).filter(line => line);
    } else if (options.input) {
      const data = JSON.parse(fs.readFileSync(options.input, 'utf-8'));
      allTexts = Array.isArray(data) ? data : data.texts || [];
    } else {
      allTexts = texts;
    }
    
    if (allTexts.length === 0) {
      console.error('Error: Please provide texts');
      process.exit(1);
    }
    
    if (!fs.existsSync(options.output)) {
      fs.mkdirSync(options.output, { recursive: true });
    }
    
    console.log(`Generating ${allTexts.length} audio files...`);
    console.log(`Output: ${path.resolve(options.output)}`);
    console.log('-' .repeat(40));
    
    let successCount = 0;
    
    for (let i = 0; i < allTexts.length; i++) {
      const text = allTexts[i];
      // 用索引避免中文文件名问题
      const filename = `audio_${i+1}.wav`;
      const outputPath = path.join(options.output, filename);
      
      console.log(`[${i + 1}/${allTexts.length}] ${text} -> ${filename}`);
      
      try {
        await generateTTS(text, outputPath, options.rate);
        successCount++;
        console.log('  OK');
      } catch (error) {
        console.log(`  FAIL: ${error.message}`);
      }
    }
    
    console.log('-' .repeat(40));
    console.log(`Done! Success: ${successCount}/${allTexts.length}`);
    console.log(`\nOutput: ${path.resolve(options.output)}`);
  });

async function generateTTS(text, outputPath, rate) {
  const rateNum = Math.max(-10, Math.min(10, parseInt(rate) || 0));
  
  // 使用临时脚本文件避免转义问题
  const script = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = ${rateNum}
$outputPath = "${outputPath.replace(/\\/g, '\\\\')}"
$synth.SetOutputToWaveFile($outputPath)
$text = "${text.replace(/"/g, '`"').replace(/'/g, "''")}"
$synth.Speak($text)
$synth.Dispose()
Write-Output "OK"
`;
  
  const scriptPath = path.join(__dirname, '_temp_tts.ps1');
  fs.writeFileSync(scriptPath, script, 'utf8');
  
  try {
    execSync(`powershell -ExecutionPolicy Bypass -File "${scriptPath}"`, { stdio: 'pipe' });
    fs.unlinkSync(scriptPath);
  } catch (e) {
    if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath);
    throw new Error(e.message);
  }
  
  if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size === 0) {
    throw new Error('File not created');
  }
  
  return outputPath;
}

program.parse();
