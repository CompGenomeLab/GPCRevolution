#!/bin/bash
#SBATCH --job-name=orthologs
#SBATCH --mem=160GB
#SBATCH --cpus-per-task=40
#SBATCH --nodes=1
#SBATCH --output=%A_%a_orthologs.out
#SBATCH --time=5:0:0
#SBATCH --account=YOUR_ACCOUNT
#SBATCH --array=0-6

# Finds the orthologs of human receptors, one array task per receptor.
# Input:  fasta/<gene>.fasta in the working folder, the UniProt sequence of each receptor
# Output: receptors/<gene>/ in the working folder; the final files end in _orthologs*
# Set the account above, the genes and the paths below, then: sbatch run_pipeline.sh (see README.md)

genes=(OR9H1 VN1R1 VN1R2 VN1R3 VN1R4 VN1R5 TAS2R2)

gene=${genes[$SLURM_ARRAY_TASK_ID]}

# Folders
main="/path/to/working_folder"
scripts="/path/to/GPCRevolution/scripts/ortholog-pipeline"
query=$main"/fasta/"$gene".fasta"
outdir=$main"/receptors/"$gene
pre=$outdir"/"$gene

# Database and tools
database="/path/to/databases/UniprotRefEuk"
fasttree="/path/to/FastTreeMP"
mafft="/path/to/mafft-linux64/mafft.bat"
iqtree2="/path/to/iqtree-2.3.6-Linux-intel/bin/iqtree2"
raxmlng="/path/to/raxml-ng/raxml-ng"

source /path/to/python_environment/bin/activate
export OMP_NUM_THREADS=$SLURM_CPUS_PER_TASK

# Stop if any command fails
set -e

mkdir -p $outdir

echo "===== 1. MMseqs2 search: $gene ====="
mmseqs createdb $query $pre"_query_db" --compressed 0 -v 3
mmseqs search $pre"_query_db" $database $pre"_search_db" $outdir"/tmp" --threads 40 -e 100000 --sub-mat blosum62.out --seed-sub-mat VTML80.out -s 7.5 --max-seqs 1000000 --remove-tmp-files 1 --prefilter-mode 0
mmseqs convertalis $pre"_query_db" $database $pre"_search_db" $pre".m8" --threads 40 --format-output query,target,theader,pident,fident,nident,alnlen,qlen,tlen,mismatch,raw,bits,qcov,tcov,evalue

echo "===== 2. Keep hits down to the third human hit and get their sequences ====="
python $scripts"/select_hits.py" --m8 $pre".m8" --query $query --human-hits 3 --max-hits 10000 --out $pre
mmseqs createsubdb --id-mode 1 $pre"_accessions.txt" $database $pre"_hits_db"
mmseqs convert2fasta $pre"_hits_db" $pre"_hits_raw.fasta"
# Headers become sp|P25021|HRH2_HUMAN|9606
python $scripts"/label_fasta.py" --fasta $pre"_hits_raw.fasta" --accessions $pre"_accessions.txt" --out $pre"_hits.fasta"

echo "===== 3. First tree ====="
# FFT-NS-2, the same as the fftns command
$mafft --retree 2 --maxiterate 0 --thread 40 $pre"_hits.fasta" > $pre"_fftns.fasta"
clipkit $pre"_fftns.fasta" -m kpic-gappy -o $pre"_fftns_kpicgappy.fasta"
$fasttree $pre"_fftns_kpicgappy.fasta" > $pre"_first.tree"

echo "===== 4. Gene clade ====="
python $scripts"/gene_clade.py" --tree $pre"_first.tree" --fasta $pre"_hits.fasta" --target-outgroup $pre"_target_outgroup.tsv" --out $pre

echo "===== 5. Second alignment (L-INS-i) ====="
$mafft --localpair --maxiterate 1000 --thread 40 $pre"_clade.fasta" > $pre"_clade_linsi.fasta"

echo "===== 6. Best model and second tree ====="
$iqtree2 -s $pre"_clade_linsi.fasta" -m MF -mfreq FO -cmin 2 -cmax 15 -T AUTO -ntmax 40 --mset JTT --mrate R -pre $pre"_bestmodel"
bmodel=$(grep "Best-fit model:" $pre"_bestmodel.log" | awk '{print $3}')
$raxmlng --search --msa $pre"_clade_linsi.fasta" --model $bmodel --data-type AA --tree pars{10},rand{10} --seed 2 --force msa_dups --force msa_names --threads auto{40} --workers auto --prefix $pre

echo "===== 7. Remove paralogs and write the orthologs ====="
python $scripts"/extract_orthologs.py" --tree $pre".raxml.bestTree" --msa $pre"_clade_linsi.fasta" --fasta $pre"_clade.fasta" --root $pre"_clade_outgroup.txt" --target-outgroup $pre"_target_outgroup.tsv" --out $pre

echo "===== Done: $gene ====="

deactivate
